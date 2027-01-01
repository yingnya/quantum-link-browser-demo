import assert from 'node:assert/strict';
const elements={};for(const id of ['#status','#connect','#disconnect','#repeat','#log','#copy','#copy-status']) elements[id]={value:'',textContent:'',disabled:false,scrollTop:0,scrollHeight:0,addEventListener(type,fn){this[type]=fn},focus(){},select(){}};
globalThis.document={querySelector:s=>elements[s],execCommand:()=>true};
globalThis.window={isSecureContext:true};globalThis.location={origin:'https://example.test',pathname:'/demo/'};
let copied='',closed=false,opens=0;
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{userAgent:'test-browser',platform:'Android',clipboard:{writeText:async text=>copied=text},serial:{requestPort:async()=>({getInfo:()=>({bluetoothServiceClassId:'82ff3820-8411-400c-b85a-55bdb32cf060'}),connected:true,open:async()=>{opens++;throw new DOMException('Failed to open serial port.','NetworkError')},close:async()=>{closed=true}})}}});
await import('./app.js');
await elements['#connect'].click();
assert.match(elements['#log'].value,/失败阶段：打开 RFCOMM 串口（重试）；NetworkError: Failed to open serial port/);
assert.match(elements['#log'].value,/安全上下文：true；Web Serial：true/);
assert.match(elements['#log'].value,/首次打开失败/);assert.equal(opens,2);assert.equal(closed,false);assert.equal(elements['#connect'].disabled,false);
await elements['#copy'].click();assert.match(copied,/Failed to open serial port/);assert.equal(elements['#copy-status'].textContent,'已复制日志');
console.log('PASS: serial open failure, staged diagnostics, cleanup and clipboard');

const {crc16,linkParamsRequest}=await import('./protocol.js');
const body=[2,2,3,254,7,1,4,5,2,0,1,9,1,0];
const frame=[0x5a,0,body.length+3,0,1,1,...body];
const crc=crc16(frame);
const reply=Uint8Array.from([...frame,crc>>>8,crc&255]);
let incoming,writes=0,finished=false;
navigator.serial.requestPort=async()=>({
 getInfo:()=>({bluetoothServiceClassId:'82ff3820-8411-400c-b85a-55bdb32cf060'}),
 async open(){
  this.readable=new ReadableStream({start(controller){incoming=controller;}});
  this.writable=new WritableStream({write(request){
   assert.deepEqual(request,linkParamsRequest());writes++;
   incoming.enqueue(reply.subarray(0,4));incoming.enqueue(reply.subarray(4));
  }});
 },
 async close(){finished=true;}
});
await elements['#connect'].click();
assert.equal(writes,1);
await elements['#repeat'].click();
assert.equal(writes,6);
assert.match(elements['#status'].textContent,/收到 LinkParams · 5\/5 次/);
assert.match(elements['#status'].textContent,/设备切片参数：1022/);
await elements['#disconnect'].click();
assert.equal(finished,true);
assert.equal(elements['#repeat'].disabled,true);
console.log('PASS: initial probe, five sequential round trips, and disconnect');
