'use strict';
// Pure export seam. No synthetic styles are advertised by the current engine.
class OriginalAppearance {
 static styles=Object.freeze(['original']);
 async create({style='original',image}){
  if(style!=='original'||!(image instanceof Uint8Array))throw Error('不支持的形象类型');
  return {style,image:Uint8Array.from(image)};
 }
}
module.exports={OriginalAppearance};
