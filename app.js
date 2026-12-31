import {Parser,linkParamsRequest,describeLinkParams} from './protocol.js';
const SERVICE='82ff3820-8411-400c-b85a-55bdb32cf060';
const status=document.querySelector('#status'),connect=document.querySelector('#connect'),disconnect=document.querySelector('#disconnect');
let port=null,reader=null,running=false,userStopping=false;
function show(s){status.textContent=s;}
async function cleanup(){
 running=false;
 if(reader){try{await reader.cancel();}catch{} }
 if(port){try{await port.close();}catch{} }
 port=null;disconnect.disabled=true;connect.disabled=false;
}
async function readResponse(p){
 const parser=new Parser();reader=p.readable.getReader();
 try{
  while(running){
   const {value,done}=await reader.read();if(done)throw Error('连接已关闭');
   if(value)for(const packet of parser.feed(value))if(packet.service===1&&packet.command===1)return describeLinkParams(packet.body);
  }
  throw Error('连接已断开');
 }finally{reader.releaseLock();reader=null;}
}
connect.addEventListener('click',async()=>{
 if(!navigator.serial){show('当前浏览器不支持 Web Serial；请使用支持该功能的 Chromium 浏览器。');return;}
 connect.disabled=true;userStopping=false;
 try{
  port=await navigator.serial.requestPort({allowedBluetoothServiceClassIds:[SERVICE],filters:[{bluetoothServiceClassId:SERVICE}]});
  const info=port.getInfo();
  if(String(info.bluetoothServiceClassId || "").toLowerCase()!==SERVICE) throw Error("所选端口不是目标 RFCOMM 服务");
  await port.open({baudRate:115200});running=true;disconnect.disabled=false;
  show('RFCOMM 已打开，正在读取只读 LinkParams…');
  const response=readResponse(port);
  response.catch(()=>{}); // A failed write or user disconnect can cancel the pending read.
  const writer=port.writable.getWriter();try{await writer.write(linkParamsRequest());}finally{writer.releaseLock();}
  let timeout;
  const params=await Promise.race([response,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('等待 LinkParams 超时')),8000);})]).finally(()=>clearTimeout(timeout));
  show(`收到 LinkParams\n协议类型：${params.support}\n认证版本：${params.authVersion}\n会话加密：${params.encryption}\n设备切片参数：${params.slice}\n绑定状态码：${params.binding}\n\n探测完成；本演示尚未实现认证、Ping/Pong 或文件传输。`);
 }catch(e){if(!userStopping)show('探测未完成：'+(e.message||String(e))+'\n请检查系统配对、浏览器权限及手表服务是否可用。');await cleanup();}
});
disconnect.addEventListener('click',async()=>{userStopping=true;await cleanup();show('已断开');});
if(!window.isSecureContext)show('需要 HTTPS 或 localhost 安全上下文。');
