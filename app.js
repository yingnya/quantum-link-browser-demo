import {Parser,linkParamsRequest,describeLinkParams} from './protocol.js';
const SERVICE='82ff3820-8411-400c-b85a-55bdb32cf060';
const VERSION='rtt-demo-1';
const status=document.querySelector('#status'),connect=document.querySelector('#connect'),disconnect=document.querySelector('#disconnect');
const logBox=document.querySelector('#log'),copy=document.querySelector('#copy'),copyStatus=document.querySelector('#copy-status');
let port=null,reader=null,portOpened=false,running=false,userStopping=false,phase='初始化';
const repeat=document.querySelector('#repeat');
const lines=[];
function log(message){
 lines.push(`${new Date().toISOString()} ${message}`);
 if(lines.length>300)lines.shift();
 logBox.value=lines.join('\n'); logBox.scrollTop=logBox.scrollHeight;
}
function show(s){status.textContent=s;}
function begin(name){phase=name;log('开始：'+name);return performance.now();}
function success(start,detail=''){log(`完成：${phase}，耗时 ${Math.round(performance.now()-start)} ms${detail?'；'+detail:''}`);}
function errorText(e){return `${e && e.name || 'Error'}: ${e && e.message || String(e)}`;}
async function cleanup(){
 running=false;
 if(reader){try{await reader.cancel();log('读取任务已取消');}catch(e){log('取消读取失败：'+errorText(e));}}
 if(portOpened){try{await port.close();log('端口已关闭');}catch(e){log('关闭端口结果：'+errorText(e));}}
 portOpened=false;port=null;disconnect.disabled=true;repeat.disabled=true;connect.disabled=false;
}
async function readResponse(p){
 const parser=new Parser();reader=p.readable.getReader();
 try{
  while(running){
   const {value,done}=await reader.read();if(done)throw Error('连接已关闭');
   if(value){log('收到数据：'+value.length+' 字节');for(const packet of parser.feed(value)){
    log(`收到协议帧：service=0x${packet.service.toString(16)} command=0x${packet.command.toString(16)} 正文=${packet.body.length} 字节`);
    if(packet.service===1&&packet.command===1)return describeLinkParams(packet.body);
   }}
  }
  throw Error('连接已断开');
 }finally{reader.releaseLock();reader=null;}
}
async function probeOnce(){
 const started=begin('发送只读 LinkParams 请求');
 const response=readResponse(port);
 response.catch(()=>{});
 const request=linkParamsRequest();
 const writer=port.writable.getWriter();
 try{await writer.write(request);}finally{writer.releaseLock();}
 log(`已发送 ${request.length} 字节，等待 LinkParams 响应`);
 phase='等待 LinkParams 响应';
 let timeout;
 const params=await Promise.race([
  response,
  new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('等待 LinkParams 超时')),8000);})
 ]).finally(()=>clearTimeout(timeout));
 return {params,ms:Math.round(performance.now()-started)};
}
async function probeRounds(count){
 repeat.disabled=true;
 disconnect.disabled=true;
 const samples=[];
 let params;
 for(let round=1;round<=count;round++){
  show(`正在读取 LinkParams · ${round}/${count}`);
  const result=await probeOnce();
  params=result.params;
  samples.push(result.ms);
  log(`完成 ${round}/${count}，往返 ${result.ms} ms；协议类型=${params.support}，认证版本=${params.authVersion}，切片参数=${params.slice}`);
 }
 const average=Math.round(samples.reduce((sum,ms)=>sum+ms,0)/samples.length);
 show(`收到 LinkParams · ${count}/${count} 次\n往返耗时：${samples.join(' / ')} ms\n平均：${average} ms\n协议类型：${params.support}\n认证版本：${params.authVersion}\n会话加密：${params.encryption}\n设备切片参数：${params.slice}\n绑定状态码：${params.binding}`);
 repeat.disabled=false;
 disconnect.disabled=false;
}
repeat.addEventListener('click',async()=>{
 if(!portOpened||repeat.disabled)return;
 try{await probeRounds(5);}
 catch(error){
  log(`失败阶段：${phase}；${errorText(error)}`);
  show('往返测试中止：'+errorText(error)+'\n请复制日志。');
  await cleanup();
 }
});
connect.addEventListener('click',async()=>{
 if(!navigator.serial){log('失败：navigator.serial 不存在');show('当前浏览器没有暴露 Web Serial。请检查浏览器版本、HTTPS 和平台支持。');return;}
 connect.disabled=true;userStopping=false;
 let start;
 try{
  start=begin('选择串口');
  log('目标 RFCOMM 服务 UUID：'+SERVICE);
  port=await navigator.serial.requestPort({allowedBluetoothServiceClassIds:[SERVICE],filters:[{bluetoothServiceClassId:SERVICE}]});
  success(start,'用户已选择端口');
  start=begin('检查端口信息');
  const info=port.getInfo();
  log('端口服务 UUID：'+String(info.bluetoothServiceClassId ?? '未提供'));
  log('端口 connected 状态：'+String(port.connected ?? '浏览器未提供'));
  if(String(info.bluetoothServiceClassId || '').toLowerCase()!==SERVICE)throw Error('所选端口不是目标 RFCOMM 服务');
  success(start);
  start=begin('打开 RFCOMM 串口');
  log('调用 SerialPort.open：baudRate=115200（RFCOMM 必填参数，不代表实际蓝牙速率）');
  show('正在打开 RFCOMM 串口…');
  try {
   await port.open({baudRate:115200});
  } catch (error) {
   if(error.name!=='NetworkError')throw error;
   log(`首次打开失败（${Math.round(performance.now()-start)} ms）：${errorText(error)}`);
   log('等待 1200 ms 后对同一个串口重试一次');
   await new Promise(resolve=>setTimeout(resolve,1200));
   start=begin('打开 RFCOMM 串口（重试）');
   await port.open({baudRate:115200});
  }
  portOpened=true;success(start);running=true;
  show('RFCOMM 已打开，正在读取只读 LinkParams…');
  await probeRounds(1);
 }catch(e){
  log(`失败阶段：${phase}；${errorText(e)}${start!==undefined?'；耗时 '+Math.round(performance.now()-start)+' ms':''}`);
  if(!userStopping)show('探测未完成：'+(e.message||String(e))+'\n请复制下方完整日志以便排查。');
  await cleanup();
 }
});
disconnect.addEventListener('click',async()=>{userStopping=true;log('用户点击断开');await cleanup();show('已断开');});
copy.addEventListener('click',async()=>{
 const text=lines.join('\n');
 try{
  if(navigator.clipboard && window.isSecureContext){await navigator.clipboard.writeText(text);copyStatus.textContent='已复制日志';return;}
  logBox.focus();logBox.select();
  if(document.execCommand('copy')){copyStatus.textContent='已复制日志';return;}
  copyStatus.textContent='请长按日志文本，全选并复制';
 }catch(e){logBox.focus();logBox.select();copyStatus.textContent='自动复制失败，请长按日志文本，全选并复制';}
});
log('Quantum Link 浏览器探测日志 '+VERSION);
log('页面：'+location.origin+location.pathname);
log('安全上下文：'+window.isSecureContext+'；Web Serial：'+Boolean(navigator.serial)+'；Clipboard：'+Boolean(navigator.clipboard));
log('浏览器：'+navigator.userAgent);
log('平台：'+(navigator.userAgentData?.platform || navigator.platform || '未知'));
log('说明：日志不记录设备名称、蓝牙地址、认证信息或数据正文；浏览器字符串和页面地址会被复制。');
if(!window.isSecureContext)show('需要 HTTPS 或 localhost 安全上下文。');
