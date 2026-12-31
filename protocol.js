// Read-only LinkParams framing adapted from QuantumLink Protocol.java, AGPL-3.0.
export function crc16(data) {
  let c = 0;
  for (const x of data) {
    c = ((c >>> 8) | (c << 8)) & 65535;
    c ^= x; c ^= (c & 255) >>> 4; c ^= (c << 12) & 65535; c ^= ((c & 255) << 5) & 65535;
  }
  return c & 65535;
}
export function linkParamsRequest() {
  const body = [1,0,2,0,3,0,4,0];
  const data = Uint8Array.from([0x5a,0,body.length+3,0,1,1,...body]);
  const crc = crc16(data); return Uint8Array.from([...data,crc >>> 8,crc & 255]);
}
export class Parser {
  constructor(){this.pending=[];this.slices=[];this.seq=0;}
  feed(data){
    this.pending.push(...data);
    if(this.pending.length>65536) throw Error('接收缓冲区超限');
    const out=[];
    while(this.pending.length>=3){
      if(this.pending[0]!==0x5a) throw Error('帧标记错误');
      const n=this.pending[1]*256+this.pending[2];
      if(n<1||n>32767) throw Error('帧长度错误');
      if(this.pending.length<n+5) break;
      const f=this.pending.splice(0,n+5), expected=f[n+3]*256+f[n+4];
      if(crc16(f.slice(0,n+3))!==expected) throw Error('帧校验失败');
      const flag=f[3], start=flag===0?4:5;
      if(flag>3||start>n+3) throw Error('分片标志错误');
      let p=f.slice(start,n+3);
      if(flag===1){this.slices=p;this.seq=(f[4]+1)&255;continue;}
      if(flag===2||flag===3){
        if(!this.slices.length||f[4]!==this.seq) throw Error('分片序号错误');
        this.seq=(this.seq+1)&255;this.slices.push(...p);
        if(this.slices.length>32768) throw Error('分片总长度超限');
        if(flag===2) continue;p=this.slices;this.slices=[];
      }
      if(p.length<2) throw Error('数据包过短');
      out.push({service:p[0],command:p[1],body:p.slice(2)});
    }
    return out;
  }
}
export function parseFields(body){
  const fields=new Map();let i=0;
  while(i<body.length){
    const tag=body[i++]; if(i===body.length&&tag===0)break;
    let size=0,count=0,v;
    do{if(i>=body.length||++count>4)throw Error('TLV 长度错误');v=body[i++];size=size*128+(v&127);}while(v&128);
    if(size>body.length-i)throw Error('TLV 数据不完整');
    fields.set(tag,body.slice(i,i+size));i+=size;
  }
  return fields;
}
export function describeLinkParams(body){
  const f=parseFields(body);
  const num=(tag,fallback)=>{const v=f.get(tag);return !v||!v.length||v.length>4?fallback:v.reduce((n,x)=>n*256+x,0);};
  const auth=f.get(5),support=num(7,-1),method=num(12,0);
  return {slice:num(2,244),support,authVersion:auth&&auth.length>=2?auth[1]:0,encryption:method===1||support===4?'AES-GCM':'AES-CBC',binding:num(9,-1)};
}
