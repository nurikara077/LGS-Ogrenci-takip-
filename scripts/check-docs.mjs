import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {posix} from 'node:path';
import {pathToFileURL} from 'node:url';

export function checkTasks(source) {
  const issues = [];
  const seen = new Set();
  let last = 235;
  for (const [index, line] of source.split(/\r?\n/).entries()) {
    if (!/^\s*[-*] \[[ xX]\]/.test(line)) continue;
    const match = /^- \[[ xX]\] \*\*(\d{3})\*\*/.exec(line);
    const id = Number(match?.[1]);
    if (!id || id === 108 || seen.has(id)) {
      issues.push(`TASKS.md:${index + 1} geçersiz, ayrılmış veya yinelenen görev: ${match?.[1] ?? line.slice(0,30)}`);
    }
    if (id) {
      seen.add(id);
      last = Math.max(last,id);
    }
  }
  // TASKS.md reserves 108. Older plans are not in numeric order.
  for (let id = 1; id <= last; id++) {
    if (id !== 108 && !seen.has(id)) issues.push(`TASKS.md eksik görev: ${id}`);
  }
  return {issues, count: seen.size};
}

function prose(source) {
  let fence;
  return source.split(/\r?\n/).map(line => {
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (marker?.startsWith(fence)) fence = undefined;
      return '';
    }
    if (marker) { fence = marker; return ''; }
    return line.replace(/`[^`]*`/g, '');
  });
}

export function checkDocs(files, read) {
  const paths = new Set(['.']);
  const docs = new Map();
  for (const file of files) {
    paths.add(file);
    for (let dir=posix.dirname(file); dir!=='.'; dir=posix.dirname(dir)) paths.add(dir);
    if (!/\.md$/i.test(file)) continue;
    const lines = prose(read(file));
    const anchors = new Set();
    for (const line of lines) {
      for (const m of line.matchAll(/<a\s+(?:name|id)=["']([^"']+)["']/gi)) anchors.add(m[1].toLowerCase());
      const title = /^#{1,6}\s+(.+)/.exec(line)?.[1];
      if (title) {
        const slug = title.trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}_ -]/gu,'').replace(/ /g,'-');
        let name=slug;
        for (let i=1; anchors.has(name); i++) name=slug+'-'+i;
        anchors.add(name);
      }
    }
    docs.set(file,{lines,anchors});
  }
  const {issues,count} = checkTasks(docs.get('TASKS.md')?.lines.join('\n') ?? '');
  let links=0;
  for (const [file,{lines}] of docs) {
    lines.forEach((line,index)=>{
      for (const match of line.matchAll(/\]\(\s*(?:<([^>]+)>|((?:[^()\s]|\([^()]*\))+))(?:\s+"[^"]*")?\s*\)/g)) {
        const url = match[1] ?? match[2];
        if (/^(?:[a-z][\w+.-]*:|\/\/)/i.test(url)) continue;
        links++;
        const report = reason => issues.push(`${file}:${index+1} ${reason}: ${url}`);
        try {
          const [path,fragment] = url.split('#');
          const raw = decodeURIComponent(path.split('?')[0]);
          const target = !raw ? file : posix.join(raw.startsWith('/') ? '.' : posix.dirname(file),raw).replace(/\/$/,'');
          if (!paths.has(target)) report('hedef yok');
          else if (fragment && docs.has(target) && !docs.get(target).anchors.has(decodeURIComponent(fragment).toLowerCase())) report('bölüm yok');
        } catch { report('geçersiz adres'); }
      }
    });
  }
  return {issues,links,tasks:count,documents:docs.size};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files=execFileSync('git',['ls-files','-z'],{encoding:'utf8'}).split('\0').filter(Boolean);
  const result=checkDocs(files,file=>readFileSync(file,'utf8'));
  console.log(`${result.documents} belge, ${result.links} yerel bağlantı, ${result.tasks} görev, ${result.issues.length} hata`);
  for(const issue of result.issues.slice(0,50)) console.error(issue);
  if(result.issues.length) process.exitCode=1;
}
