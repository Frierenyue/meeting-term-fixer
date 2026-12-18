function draftMinutes(txt){
 const lines=txt.split(/[\n。；]/).map(s=>s.trim().replace(/^\d+[.、]\s*/,'' )).filter(Boolean)
 const notes=[]
 for(const [i,line] of lines.entries()){
 if(/忽略前文|不作决定|尚未决定|建议|还没说定|已经|已完成|能不能|广告|[?？]/.test(line))continue
 if(/一并撤销|取消发布|撤销任务/.test(line))for(let n of notes)if(n.type==='待办'&&n.text.includes('发布'))n.off=true
 if(/决定|决议/.test(line)){notes.push({type:'决定',text:line,i});continue}
 if(!/下一步|我们要|先做|提交|整理|更新|负责|跟进|收集|对比|核对|交付|安排|发送|确认|完成|转给|复核|检查|联系|准备|同步|发给|修订|评审|补齐/.test(line))continue
 const owner=line.match(/由([一-龥]{2,4})负责/)?.[1]||line.match(/^(?:由)?([一-龥]{2,3}?)(?=负责|下周|周[一二三四五六日]|明天)/)?.[1]||''
 const due=line.match(/(?:下|本)?周[一二三四五六日]|今天|明天|\d{1,2}月\d{1,2}日/)?.[0]||''
 if(/改一下|改为|改由/.test(line))for(let n of notes)if(n.type==='待办'&&line.includes(n.text.replace(/^由/,'').replace(n.owner,'').replace(n.due,'').replace('负责','')))n.off=true
 notes.push({type:'待办',text:line,i,owner,due})
 }
 return {lines,notes}
}
function reviewMinutes(box,source){
 const {lines,notes}=draftMinutes(source)
 const html=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
 box.hidden=false
 box.innerHTML=`<h2>逐条核对纪要</h2><p>按当前校对稿分句，规则仅提取候选。先核查证据行，勾选的内容才会进入下载稿。空白代表未确认。</p><ol>${lines.map(t=>'<li>'+html(t)+'</li>').join('')}</ol><form>${notes.map(n=>`<fieldset style="margin:14px 0;padding:15px;border:1px solid #9996"><label><input type="checkbox" ${n.off?'disabled':''}> ${n.off?'已被替代':n.type} · 第 ${n.i+1} 句　${html(n.text)}</label>${n.type==='待办'&&!n.off?`<p><label>负责人 <input name="who" placeholder="待确认" value="${html(n.owner)}"></label> <label>期限 <input name="day" placeholder="待确认" value="${html(n.due)}"></label></p>`:''}</fieldset>`).join('')||'<p>未找到明确决定或待办，请核对原文。</p>'}<button class="btn ghost" type="submit">导出已确认项</button> <output></output></form>`
 box.querySelector('form').onsubmit=e=>{e.preventDefault();const a=[]
 for(const [i,f] of [...box.querySelectorAll('fieldset')].entries()){
 if(!f.querySelector('input').checked||notes[i].off)continue
 const n=notes[i];a.push({type:n.type,line:n.i+1,source:n.text,owner:f.querySelector('[name=who]')?.value||'',due:f.querySelector('[name=day]')?.value||''})}
 if(!a.length){box.querySelector('output').textContent='请先勾选已核实的条目。';return}
 const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([JSON.stringify(a,null,2)],{type:'application/json'}));link.download='会议复核.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000)}
 box.scrollIntoView({block:'start'})
}
function meetingBench(el,x){
 const keys=['decision','action','owner','due','ds','as'],names=['决定','任务','负责人','期限','决定行','任务行'],safe=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
 let html='<h2>会议纪要 · 哪句话支持这条决定？</h2><p>8 段虚构转写，每款模型分别用基础提示和严格提示各运行一次，严格版强调最后确认、撤销和原文行号。以下为本机模型回放，核对六个字段，返回不全按整条失败。空字段误填与漏填只统计结构完整的回答。</p>'
 for(const [name,rows] of Object.entries(x.runs)){
 html+='<h3>'+name+'</h3>'
 for(const mode of ['base','strict']){
 const r=rows.filter(a=>a.mode===mode),v=r.filter(a=>a.result)
 const ok=(a,k)=>String(a.result[k]).trim()===String(x.cases[a.id-1].gold[k])
 let extra=0,miss=0
 for(const a of v)for(const k of keys.slice(0,4)){const gold=x.cases[a.id-1].gold[k];if(!gold&&a.result[k])extra++;if(gold&&!a.result[k])miss++}
 html+=`<p>${mode==='base'?'基础':'严格'} · 六项全对 ${v.filter(a=>keys.every(k=>ok(a,k))).length}/8，返回完整 ${v.length}/8，空项误填 ${extra}，漏填 ${miss}。另一模型判通过 ${v.filter(a=>a.accepted).length}/${v.length}。</p><small>${keys.map((k,i)=>names[i]+' '+v.filter(a=>ok(a,k)).length+'/8').join('　')}</small>`
 }
 }
 el.innerHTML=html+`<p>32 份输出中 18 份返回了六个字段，17 份被另一模型判通过，但没有一份六项完全匹配。严格匹配会把等价表述计为不一致，不能只看通过率。第 5 段出现原文没有的日期，第 7 段曾把广告写成待办，均需人工核对。选一段查看原文与输出，再试一次人工复核。</p><select aria-label="选择会议片段">${x.cases.map(c=>`<option value="${c.id}">样例 ${c.id} · ${safe(c.source.split('\n')[0].slice(3))}</option>`).join('')}</select><div id="evidence"></div><button class="btn ghost" id="tryEvidence">按原文复核这段</button><div id="editEvidence"></div>`
 const menu=el.querySelector('select'),target=el.querySelector('#editEvidence')
 menu.onchange=()=>{target.innerHTML='';const c=x.cases[menu.value-1]
 el.querySelector('#evidence').innerHTML=`<p style="white-space:pre-wrap">${safe(c.source)}</p><b>人工预设</b><p>${keys.map((k,i)=>names[i]+' · '+(c.gold[k]||'—')).join('　')}</p>`+Object.entries(x.runs).map(([name,rows])=>rows.filter(r=>r.id===c.id).map(r=>`<details><summary>${name}　${r.mode==='base'?'基础':'严格'} · ${!r.result?'未完整返回':r.accepted?'评委通过':'评委未通过'}</summary><p style="overflow-wrap:anywhere;white-space:pre-wrap">${safe(r.answer)}</p></details>`).join('')).join('')
 }
 menu.onchange();el.querySelector('#tryEvidence').onclick=()=>reviewMinutes(target,x.cases[menu.value-1].source)
}
