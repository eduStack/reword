// TG-05 isolated fixture preparation and structural validation; Node.js, no dependencies.
// No model requests, no reading of published translations, no automatic publication.
import {execFileSync} from 'node:child_process';
import {readFileSync, writeFileSync, mkdirSync, realpathSync} from 'node:fs';
import {resolve, dirname, join, relative, isAbsolute} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

function makePacket(m, c, source) {
  const w=m.works.find(w=>w.id===c.work_id);
  if(!w||!Array.isArray(source.paragraphs)||source.paragraphs.length!==w.paragraph_count)throw Error("source count mismatch");
  const ps=source.paragraphs;
  if(!Number.isInteger(c.start)||!Number.isInteger(c.end)||c.start<0||c.end<c.start||c.end>=ps.length)throw Error("invalid range");
  const p=(i)=>{const x=ps[i];if(!x||typeof x.t!=="string"||!x.t.trim())throw Error("empty source");return {id:"p"+String(i).padStart(6,"0"),text:x.t,heading:x.h===true,chapter:x.c??null}};
  const target=Array.from({length:c.end-c.start+1},(_,i)=>p(c.start+i));
  if(target.some(x=>x.heading)||new Set(target.map(x=>x.chapter)).size!==1)throw Error("unexpected chapter boundary");
  return {case_id:c.id,work_id:c.work_id,source_commit:m.source_commit,source_blob:w.source_blob,paragraph_ids:target.map(x=>x.id),target,previous_source:Array.from({length:Math.min(2,c.start)},(_,i)=>p(Math.max(0,c.start-2)+i)),following_source:Array.from({length:Math.min(2,ps.length-c.end-1)},(_,i)=>p(c.end+1+i))};
}
function validateCandidate(packet, candidate) {
  const errors=[];
  if(!candidate||candidate.chunk_id!==packet.case_id)errors.push("chunk_id mismatch");
  const ts=candidate?.translations;
  if(!Array.isArray(ts))return [...errors,"translations must be an array"];
  if(ts.length!==packet.paragraph_ids.length)errors.push("paragraph count mismatch");
  const seen=new Set();
  for(let i=0;i<ts.length;i++){const t=ts[i];if(!t||t.id!==packet.paragraph_ids[i])errors.push("ID mismatch at "+i);if(seen.has(t?.id))errors.push("duplicate ID at "+i);seen.add(t?.id);if(typeof t?.text!=="string"||!t.text.trim())errors.push("empty text at "+i)}
  return errors;
}

function hash(algorithm, data) { return createHash(algorithm).update(data).digest('hex'); }
function main() {
  const [cmd, a, b] = process.argv.slice(2);
  if (cmd === 'validate' && a && b) {
    const packet=JSON.parse(readFileSync(a,'utf8'));
    const candidate=JSON.parse(readFileSync(b,'utf8'));
    const errors=validateCandidate(packet,candidate);
    console.log(JSON.stringify({structural_pass:errors.length===0,errors,semantic_review:'not_performed'},null,2));
    if(errors.length)process.exitCode=1;
    return;
  }
  if (cmd !== 'prepare' || !a || b) throw Error('Usage: prepare.mjs prepare <new-output-directory> | validate <packet.json> <candidate.json>');
  const here=dirname(fileURLToPath(import.meta.url));
  const manifest=JSON.parse(readFileSync(join(here,'manifest.json'),'utf8'));
  const repo=realpathSync(execFileSync('git',['-C',here,'rev-parse','--show-toplevel'],{encoding:'utf8'}).trim());
  const output=resolve(a);
  const parent=realpathSync(dirname(output));
  const dest=join(parent,output.split(/[\\/]/).pop());
  const rel=relative(repo,dest);
  if(!rel||(!rel.startsWith('..'+(process.platform==='win32'?'\\':'/'))&&rel!=='..'&&!isAbsolute(rel)))throw Error('Output must be outside repository');
  const sources={}; const hashes={};
  for(const w of manifest.works) {
    const bytes=execFileSync('git',['-C',repo,'show',manifest.source_commit+':works/'+w.id+'/original.json'],{maxBuffer:32*1024*1024});
    const blob=hash('sha1',Buffer.concat([Buffer.from('blob '+bytes.length+'\0'),bytes]));
    if(blob!==w.source_blob)throw Error('Frozen source blob mismatch: '+w.id);
    hashes[w.id]=hash('sha256',bytes);
    sources[w.id]=JSON.parse(bytes.toString('utf8'));
  }
  const packets=manifest.cases.map(c=>({...makePacket(manifest,c,sources[c.work_id]),source_hash:hashes[c.work_id]}));
  const seen=new Set();
  for(const p of packets)for(const id of p.paragraph_ids){const key=p.work_id+':'+id;if(seen.has(key))throw Error('Overlapping target: '+key);seen.add(key)}
  mkdirSync(dest); // Fail if already exists; no overwrite.
  for(const p of packets)writeFileSync(join(dest,p.case_id+'.json'),JSON.stringify(p,null,2)+'\n',{flag:'wx'});
  writeFileSync(join(dest,'source-hashes.json'),JSON.stringify(hashes,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify({prepared:packets.length,source_hashes:hashes,model_calls:0},null,2));
}
try{main()}catch(e){console.error(e.message);process.exitCode=1}
