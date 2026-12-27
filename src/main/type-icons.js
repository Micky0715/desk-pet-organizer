'use strict';

const {win32:path}=require('node:path');

// Ask only for a Windows type association, never thumbnails, real paths,
// shortcuts, per-file icons or executable resources. Results are useful only
// if available before the overlay loads. Don't delay a task for them.
const types=new Set(('txt md rtf pdf doc docx xls xlsx csv ppt pptx odt ods zip gz tar rar 7z png jpg jpeg gif bmp webp').split(' '));
function startTypeIcons(routes,items,folder,getIcon) {
  const urls={};
  if(!/^[A-Z]:\\/i.test(folder)||typeof getIcon!=='function')return urls;
  const requests=new Map();
  for(const route of routes.slice(0,3)){
    const id=route.taskId;
    if(!/^t[1-9]\d*$/.test(id))continue;
    const name=items[Number(id.slice(1))-1]?.name;
    if(typeof name!=='string')continue;
    const extension=path.extname(name).slice(1).toLowerCase();
    if(!types.has(extension))continue;
    if(!requests.has(extension)){
      const probe=path.join(folder,'tidypet-file-type.'+extension);
      const request=Promise.resolve().then(()=>getIcon(probe,{size:'normal'})).then(image=>{
        if(!image||image.isEmpty())return null;
        const url=image.toDataURL();
        return url.length<=65536&&url.startsWith('data:image/png;base64,')?url:null;
      }).catch(()=>null);
      requests.set(extension,request);
    }
    requests.get(extension).then(url=>{if(url)urls[id]=url;});
  }
  return urls;
}
module.exports={startTypeIcons};
