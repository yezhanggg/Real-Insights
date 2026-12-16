const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["assets/index-Cioni8Zu.js","assets/rolldown-runtime-BLXQ4ufn.js","assets/r3f-LaKOkgkE.js","assets/add-dom-event-CNZ7qqmn.js","assets/index-D63oNkHv.css"])))=>i.map(i=>d[i]);
import{r as e}from"./rolldown-runtime-BLXQ4ufn.js";import{$ as t,$t as n,A as r,At as i,B as a,Bt as o,C as s,Ct as c,D as l,Dt as u,E as d,Et as f,F as p,Ft as m,G as h,Gt as g,H as _,Ht as v,I as y,It as b,J as x,Jt as S,K as C,Kt as w,L as T,Lt as E,M as D,Mt as O,N as k,Nt as A,O as j,Ot as M,P as N,Pt as P,Q as F,Qt as ee,R as te,Rt as I,S as L,St as R,T as ne,Tt as z,U as re,Ut as ie,V as ae,Vt as oe,W as B,Wt as se,X as ce,Xt as le,Y as ue,Yt as de,Z as fe,Zt as pe,_ as me,_n as he,_t as ge,a as _e,an as ve,at as ye,b as be,bt as xe,cn as Se,ct as Ce,dn as V,dt as we,en as Te,et as Ee,fn as H,ft as De,gn as Oe,gt as ke,h as Ae,hn as je,ht as Me,i as Ne,it as Pe,j as Fe,jt as Ie,k as Le,kt as Re,ln as ze,lt as Be,m as Ve,mn as He,mt as Ue,nn as We,nt as Ge,on as Ke,ot as qe,pn as Je,pt as Ye,q as Xe,qt as Ze,rn as Qe,rt as $e,st as et,tn as tt,tt as nt,un as rt,ut as it,v as at,vn as ot,w as st,wt as ct,x as lt,xt as U,yt as ut,z as dt,zt as ft}from"./r3f-LaKOkgkE.js";import{A as pt,At as mt,Bt as W,C as ht,Ct as gt,D as _t,Dt as vt,E as yt,Et as G,F as bt,Ft as xt,Gt as St,Ht as Ct,I as wt,It as Tt,Kt as Et,L as K,Lt as Dt,M as Ot,Mt as kt,N as At,Nt as jt,O as Mt,Ot as Nt,P as Pt,Pt as Ft,R as It,Rt as Lt,S as Rt,St as zt,T as Bt,Tt as Vt,Ut as Ht,Wt as Ut,_ as Wt,_t as Gt,a as Kt,at as qt,b as Jt,bt as Yt,c as Xt,ct as Zt,d as Qt,dt as $t,f as en,ft as tn,g as nn,gt as rn,h as an,ht as on,it as sn,j as cn,jt as ln,k as un,kt as dn,l as fn,lt as pn,m as mn,mt as hn,n as gn,nt as _n,o as vn,ot as yn,p as bn,pt as xn,r as Sn,rt as Cn,s as wn,st as Tn,tt as En,u as Dn,ut as On,v as kn,vt as An,w as jn,wt as Mn,x as Nn,xt as Pn,y as Fn,yt as In,zt as Ln}from"./index-Cioni8Zu.js";function Rn(e,t=!1){let n=e[0].index!==null,r=new Set(Object.keys(e[0].attributes)),i=new Set(Object.keys(e[0].morphAttributes)),a={},o={},s=e[0].morphTargetsRelative,c=new Le;c.morphTargetsRelative=s;let l=0;for(let u=0;u<e.length;++u){let d=e[u],f=0,p=0;if(n!==(d.index!==null))return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. All geometries must have compatible attributes; make sure index attribute exists among all geometries, or in none of them.`),null;for(let e in d.attributes){if(!r.has(e))return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. All geometries must have compatible attributes; make sure "`+e+`" attribute exists among all geometries, or in none of them.`),null;a[e]===void 0&&(a[e]=[]),a[e].push(d.attributes[e]),f++}if(f!==r.size)return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. Make sure all geometries have the same number of attributes.`),null;if(s!==d.morphTargetsRelative)return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. .morphTargetsRelative must be consistent throughout all geometries.`),null;for(let t in d.morphAttributes){if(!i.has(t))return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`.  .morphAttributes must be consistent throughout all geometries.`),null;if(d.morphAttributes[t].length!==e[0].morphAttributes[t].length)return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. All geometries must have the same number of morph targets for the "`+t+`" morph attribute.`),null;o[t]===void 0&&(o[t]=[]),o[t].push(d.morphAttributes[t]),p++}if(p!==i.size)return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. Make sure all geometries have the same number of morph attributes.`),null;if(t){let e;if(n)e=d.index.count;else if(d.attributes.position!==void 0)e=d.attributes.position.count;else return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index `+u+`. The geometry must have either an index or a position attribute`),null;c.addGroup(l,e,u),l+=e}}if(n){let t=0,n=[];for(let r=0;r<e.length;++r){let i=e[r].index;for(let e=0;e<i.count;++e)n.push(i.getX(e)+t);t+=e[r].attributes.position.count}c.setIndex(n)}for(let e in a){let t=zn(a[e]);if(!t)return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed while trying to merge the `+e+` attribute.`),null;c.setAttribute(e,t)}for(let e in o){let t=o[e][0].length;if(t!==0){c.morphAttributes=c.morphAttributes||{},c.morphAttributes[e]=[];for(let n=0;n<t;++n){let t=[];for(let r=0;r<o[e].length;++r)t.push(o[e][r][n]);let r=zn(t);if(!r)return console.error(`THREE.BufferGeometryUtils: .mergeGeometries() failed while trying to merge the `+e+` morphAttribute.`),null;c.morphAttributes[e].push(r)}}}return c}function zn(e){let t,n,r,i=-1,a=0;for(let o=0;o<e.length;++o){let s=e[o];if(t===void 0&&(t=s.array.constructor),t!==s.array.constructor)return console.error(`THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.array must be of consistent array types across matching attributes.`),null;if(n===void 0&&(n=s.itemSize),n!==s.itemSize)return console.error(`THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.itemSize must be consistent across matching attributes.`),null;if(r===void 0&&(r=s.normalized),r!==s.normalized)return console.error(`THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.normalized must be consistent across matching attributes.`),null;if(i===-1&&(i=s.gpuType),i!==s.gpuType)return console.error(`THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.gpuType must be consistent across matching attributes.`),null;a+=s.count*n}let o=new t(a),s=new j(o,n,r),c=0;for(let t=0;t<e.length;++t){let r=e[t];if(r.isInterleavedBufferAttribute){let e=c/n;for(let t=0,i=r.count;t<i;t++)for(let i=0;i<n;i++){let n=r.getComponent(t,i);s.setComponent(t+e,i,n)}}else o.set(r.array,c);c+=r.count*n}return i!==void 0&&(s.gpuType=i),s}function Bn(e,t){if(t===0)return console.warn(`THREE.BufferGeometryUtils.toTrianglesDrawMode(): Geometry already defined as triangles.`),e;if(t===2||t===1){let n=e.getIndex();if(n===null){let t=[],r=e.getAttribute(`position`);if(r!==void 0){for(let e=0;e<r.count;e++)t.push(e);e.setIndex(t),n=e.getIndex()}else return console.error(`THREE.BufferGeometryUtils.toTrianglesDrawMode(): Undefined position attribute. Processing not possible.`),e}let r=n.count-2,i=[];if(t===2)for(let e=1;e<=r;e++)i.push(n.getX(0)),i.push(n.getX(e)),i.push(n.getX(e+1));else for(let e=0;e<r;e++)e%2==0?(i.push(n.getX(e)),i.push(n.getX(e+1)),i.push(n.getX(e+2))):(i.push(n.getX(e+2)),i.push(n.getX(e+1)),i.push(n.getX(e)));return i.length/3!==r&&console.error(`THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unable to generate correct amount of triangles.`),e.setIndex(i),e.clearGroups(),e}return console.error(`THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unknown draw mode:`,t),e}function Vn(e){let t=new Map,n=new Map,r=e.clone();return Hn(e,r,function(e,r){t.set(r,e),n.set(e,r)}),r.traverse(function(e){if(!e.isSkinnedMesh)return;let r=e,i=t.get(e),a=i.skeleton.bones;r.skeleton=i.skeleton.clone(),r.bindMatrix.copy(i.bindMatrix),r.skeleton.bones=a.map(function(e){return n.get(e)}),r.bind(r.skeleton,r.bindMatrix)}),r}function Hn(e,t,n){n(e,t);for(let r=0;r<e.children.length;r++)Hn(e.children[r],t.children[r],n)}var Un=class extends ke{constructor(e){super(e),this.dracoLoader=null,this.ktx2Loader=null,this.meshoptDecoder=null,this.pluginCallbacks=[],this.register(function(e){return new Jn(e)}),this.register(function(e){return new Yn(e)}),this.register(function(e){return new Xn(e)}),this.register(function(e){return new ar(e)}),this.register(function(e){return new or(e)}),this.register(function(e){return new sr(e)}),this.register(function(e){return new Qn(e)}),this.register(function(e){return new $n(e)}),this.register(function(e){return new er(e)}),this.register(function(e){return new tr(e)}),this.register(function(e){return new qn(e)}),this.register(function(e){return new nr(e)}),this.register(function(e){return new Zn(e)}),this.register(function(e){return new ir(e)}),this.register(function(e){return new rr(e)}),this.register(function(e){return new Gn(e)}),this.register(function(e){return new cr(e,J.EXT_MESHOPT_COMPRESSION)}),this.register(function(e){return new cr(e,J.KHR_MESHOPT_COMPRESSION)}),this.register(function(e){return new lr(e)})}load(e,t,n,r){let i=this,a;if(this.resourcePath!==``)a=this.resourcePath;else if(this.path!==``){let t=ge.extractUrlBase(e);a=ge.resolveURL(t,this.path)}else a=ge.extractUrlBase(e);this.manager.itemStart(e);let o=function(t){r?r(t):console.error(t),i.manager.itemError(e),i.manager.itemEnd(e)},s=new re(this.manager);s.setPriority(this.priority),s.setCache(this.cache),s.setPath(this.path),s.setResponseType(`arraybuffer`),s.setRequestHeader(this.requestHeader),s.setWithCredentials(this.withCredentials),s.load(e,function(n){try{i.parse(n,a,function(n){t(n),i.manager.itemEnd(e)},o)}catch(e){o(e)}},n,o)}setDRACOLoader(e){return this.dracoLoader=e,this}setKTX2Loader(e){return this.ktx2Loader=e,this}setMeshoptDecoder(e){return this.meshoptDecoder=e,this}register(e){return this.pluginCallbacks.indexOf(e)===-1&&this.pluginCallbacks.push(e),this}unregister(e){return this.pluginCallbacks.indexOf(e)!==-1&&this.pluginCallbacks.splice(this.pluginCallbacks.indexOf(e),1),this}parse(e,t,n,r){let i,a={},o={},s=new TextDecoder;if(typeof e==`string`)i=JSON.parse(e);else if(e instanceof ArrayBuffer){if(s.decode(new Uint8Array(e,0,4))===ur){try{a[J.KHR_BINARY_GLTF]=new pr(e)}catch(e){r&&r(e);return}i=JSON.parse(a[J.KHR_BINARY_GLTF].content)}else i=JSON.parse(s.decode(e))}else i=e;if(i.asset===void 0||i.asset.version[0]<2){r&&r(Error(`THREE.GLTFLoader: Unsupported asset. glTF versions >=2.0 are supported.`));return}let c=new zr(i,{path:t||this.resourcePath||``,crossOrigin:this.crossOrigin,priority:this.priority,cache:this.cache,withCredentials:this.withCredentials,requestHeader:this.requestHeader,manager:this.manager,ktx2Loader:this.ktx2Loader,meshoptDecoder:this.meshoptDecoder});c.fileLoader.setRequestHeader(this.requestHeader);for(let e=0;e<this.pluginCallbacks.length;e++){let t=this.pluginCallbacks[e](c);t.name||console.error(`THREE.GLTFLoader: Invalid plugin found: missing name`),o[t.name]=t,a[t.name]=!0}if(i.extensionsUsed)for(let e=0;e<i.extensionsUsed.length;++e){let t=i.extensionsUsed[e],n=i.extensionsRequired||[];switch(t){case J.KHR_MATERIALS_UNLIT:a[t]=new Kn;break;case J.KHR_DRACO_MESH_COMPRESSION:a[t]=new mr(i,this.dracoLoader);break;case J.KHR_TEXTURE_TRANSFORM:a[t]=new hr;break;case J.KHR_MESH_QUANTIZATION:a[t]=new gr;break;default:n.indexOf(t)>=0&&o[t]===void 0&&console.warn(`THREE.GLTFLoader: Unknown extension "`+t+`".`)}}c.setExtensions(a),c.setPlugins(o),c.parse(n,r)}parseAsync(e,t){let n=this;return new Promise(function(r,i){n.parse(e,t,r,i)})}};function Wn(){let e={};return{get:function(t){return e[t]},add:function(t,n){e[t]=n},remove:function(t){delete e[t]},removeAll:function(){e={}}}}function q(e,t,n){let r=e.json.materials[t];return r.extensions&&r.extensions[n]?r.extensions[n]:null}var J={KHR_BINARY_GLTF:`KHR_binary_glTF`,KHR_DRACO_MESH_COMPRESSION:`KHR_draco_mesh_compression`,KHR_LIGHTS_PUNCTUAL:`KHR_lights_punctual`,KHR_MATERIALS_CLEARCOAT:`KHR_materials_clearcoat`,KHR_MATERIALS_DIFFUSE_ROUGHNESS:`KHR_materials_diffuse_roughness`,KHR_MATERIALS_DISPERSION:`KHR_materials_dispersion`,KHR_MATERIALS_IOR:`KHR_materials_ior`,KHR_MATERIALS_SHEEN:`KHR_materials_sheen`,KHR_MATERIALS_SPECULAR:`KHR_materials_specular`,KHR_MATERIALS_TRANSMISSION:`KHR_materials_transmission`,KHR_MATERIALS_IRIDESCENCE:`KHR_materials_iridescence`,KHR_MATERIALS_ANISOTROPY:`KHR_materials_anisotropy`,KHR_MATERIALS_UNLIT:`KHR_materials_unlit`,KHR_MATERIALS_VOLUME:`KHR_materials_volume`,KHR_TEXTURE_BASISU:`KHR_texture_basisu`,KHR_TEXTURE_TRANSFORM:`KHR_texture_transform`,KHR_MESH_QUANTIZATION:`KHR_mesh_quantization`,KHR_MATERIALS_EMISSIVE_STRENGTH:`KHR_materials_emissive_strength`,EXT_MATERIALS_BUMP:`EXT_materials_bump`,EXT_TEXTURE_WEBP:`EXT_texture_webp`,EXT_TEXTURE_AVIF:`EXT_texture_avif`,EXT_MESHOPT_COMPRESSION:`EXT_meshopt_compression`,KHR_MESHOPT_COMPRESSION:`KHR_meshopt_compression`,EXT_MESH_GPU_INSTANCING:`EXT_mesh_gpu_instancing`},Gn=class{constructor(e){this.parser=e,this.name=J.KHR_LIGHTS_PUNCTUAL,this.cache={refs:{},uses:{}}}_markDefs(){let e=this.parser,t=this.parser.json.nodes||[];for(let n=0,r=t.length;n<r;n++){let r=t[n];r.extensions&&r.extensions[this.name]&&r.extensions[this.name].light!==void 0&&e._addNodeRef(this.cache,r.extensions[this.name].light)}}_loadLight(e){let t=this.parser,n=`light:`+e,r=t.cache.get(n);if(r)return r;let i=t.json,a=((i.extensions&&i.extensions[this.name]||{}).lights||[])[e],o,s=new k(0xffffff);a.color!==void 0&&s.setRGB(a.color[0],a.color[1],a.color[2],Me);let c=a.range===void 0?0:a.range;switch(a.type){case`directional`:o=new dt(s),o.target.position.set(0,0,-1),o.add(o.target);break;case`point`:o=new I(s),o.distance=c;break;case`spot`:o=new Qe(s),o.distance=c,a.spot=a.spot||{},a.spot.innerConeAngle=a.spot.innerConeAngle===void 0?0:a.spot.innerConeAngle,a.spot.outerConeAngle=a.spot.outerConeAngle===void 0?Math.PI/4:a.spot.outerConeAngle,o.angle=a.spot.outerConeAngle,o.penumbra=1-a.spot.innerConeAngle/a.spot.outerConeAngle,o.target.position.set(0,0,-1),o.add(o.target);break;default:throw Error(`THREE.GLTFLoader: Unexpected light type: `+a.type)}return o.position.set(0,0,0),jr(o,a),a.intensity!==void 0&&(o.intensity=a.intensity),o.name=t.createUniqueName(a.name||`light_`+e),r=Promise.resolve(o),t.cache.add(n,r),r}getDependency(e,t){if(e===`light`)return this._loadLight(t)}createNodeAttachment(e){let t=this,n=this.parser,r=n.json.nodes[e],i=(r.extensions&&r.extensions[this.name]||{}).light;return i===void 0?null:this._loadLight(i).then(function(e){return n._getNodeRef(t.cache,i,e)})}},Kn=class{constructor(){this.name=J.KHR_MATERIALS_UNLIT}getMaterialType(){return c}extendParams(e,t,n){let r=[];e.color=new k(1,1,1),e.opacity=1;let i=t.pbrMetallicRoughness;if(i){if(Array.isArray(i.baseColorFactor)){let t=i.baseColorFactor;e.color.setRGB(t[0],t[1],t[2],Me),e.opacity=t[3]}i.baseColorTexture!==void 0&&r.push(n.assignTexture(e,`map`,i.baseColorTexture,S))}return Promise.all(r)}},qn=class{constructor(e){this.parser=e,this.name=J.KHR_MATERIALS_EMISSIVE_STRENGTH}extendMaterialParams(e,t){let n=q(this.parser,e,this.name);return n===null||n.emissiveStrength!==void 0&&(t.emissiveIntensity=n.emissiveStrength),Promise.resolve()}},Jn=class{constructor(e){this.parser=e,this.name=J.KHR_MATERIALS_CLEARCOAT}getMaterialType(e){return q(this.parser,e,this.name)===null?null:z}extendMaterialParams(e,t){let n=q(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];if(n.clearcoatFactor!==void 0&&(t.clearcoat=n.clearcoatFactor),n.clearcoatTexture!==void 0&&r.push(this.parser.assignTexture(t,`clearcoatMap`,n.clearcoatTexture)),n.clearcoatRoughnessFactor!==void 0&&(t.clearcoatRoughness=n.clearcoatRoughnessFactor),n.clearcoatRoughnessTexture!==void 0&&r.push(this.parser.assignTexture(t,`clearcoatRoughnessMap`,n.clearcoatRoughnessTexture)),n.clearcoatNormalTexture!==void 0&&(r.push(this.parser.assignTexture(t,`clearcoatNormalMap`,n.clearcoatNormalTexture)),n.clearcoatNormalTexture.scale!==void 0)){let e=n.clearcoatNormalTexture.scale;t.clearcoatNormalScale=new V(e,e)}return Promise.all(r)}},Yn=class{constructor(e){this.parser=e,this.name=J.KHR_MATERIALS_DIFFUSE_ROUGHNESS}getMaterialType(e){return q(this.parser,e,this.name)===null?null:z}extendMaterialParams(e,t){let n=q(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];return t.diffuseRoughness=n.diffuseRoughnessFactor===void 0?0:n.diffuseRoughnessFactor,n.diffuseRoughnessTexture!==void 0&&r.push(this.parser.assignTexture(t,`diffuseRoughnessMap`,n.diffuseRoughnessTexture)),Promise.all(r)}},Xn=class{constructor(e){this.parser=e,this.name=J.KHR_MATERIALS_DISPERSION}getMaterialType(e){return q(this.parser,e,this.name)===null?null:z}extendMaterialParams(e,t){let n=q(this.parser,e,this.name);return n===null||(t.dispersion=n.dispersion===void 0?0:n.dispersion),Promise.resolve()}},Zn=class{constructor(e){this.parser=e,this.name=J.KHR_MATERIALS_IRIDESCENCE}getMaterialType(e){return q(this.parser,e,this.name)===null?null:z}extendMaterialParams(e,t){let n=q(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];return n.iridescenceFactor!==void 0&&(t.iridescence=n.iridescenceFactor),n.iridescenceTexture!==void 0&&r.push(this.parser.assignTexture(t,`iridescenceMap`,n.iridescenceTexture)),n.iridescenceIor!==void 0&&(t.iridescenceIOR=n.iridescenceIor),n.iridescenceThicknessMinimum!==void 0&&(t.iridescenceThicknessMinimum=n.iridescenceThicknessMinimum),n.iridescenceThicknessMaximum!==void 0&&(t.iridescenceThicknessMaximum=n.iridescenceThicknessMaximum),n.iridescenceThicknessTexture!==void 0&&r.push(this.parser.assignTexture(t,`iridescenceThicknessMap`,n.iridescenceThicknessTexture)),Promise.all(r)}},Qn=class{constructor(e){this.parser=e,this.name=J.KHR_MATERIALS_SHEEN}getMaterialType(e){return q(this.parser,e,this.name)===null?null:z}extendMaterialParams(e,t){let n=q(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];if(t.sheenColor=new k(0,0,0),t.sheenRoughness=0,t.sheen=1,n.sheenColorFactor!==void 0){let e=n.sheenColorFactor;t.sheenColor.setRGB(e[0],e[1],e[2],Me)}return n.sheenRoughnessFactor!==void 0&&(t.sheenRoughness=n.sheenRoughnessFactor),n.sheenColorTexture!==void 0&&r.push(this.parser.assignTexture(t,`sheenColorMap`,n.sheenColorTexture,S)),n.sheenRoughnessTexture!==void 0&&r.push(this.parser.assignTexture(t,`sheenRoughnessMap`,n.sheenRoughnessTexture)),Promise.all(r)}},$n=class{constructor(e){this.parser=e,this.name=J.KHR_MATERIALS_TRANSMISSION}getMaterialType(e){return q(this.parser,e,this.name)===null?null:z}extendMaterialParams(e,t){let n=q(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];return n.transmissionFactor!==void 0&&(t.transmission=n.transmissionFactor),n.transmissionTexture!==void 0&&r.push(this.parser.assignTexture(t,`transmissionMap`,n.transmissionTexture)),Promise.all(r)}},er=class{constructor(e){this.parser=e,this.name=J.KHR_MATERIALS_VOLUME}getMaterialType(e){return q(this.parser,e,this.name)===null?null:z}extendMaterialParams(e,t){let n=q(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];t.thickness=n.thicknessFactor===void 0?0:n.thicknessFactor,n.thicknessTexture!==void 0&&r.push(this.parser.assignTexture(t,`thicknessMap`,n.thicknessTexture)),t.attenuationDistance=n.attenuationDistance||1/0;let i=n.attenuationColor||[1,1,1];return t.attenuationColor=new k().setRGB(i[0],i[1],i[2],Me),Promise.all(r)}},tr=class{constructor(e){this.parser=e,this.name=J.KHR_MATERIALS_IOR}getMaterialType(e){return q(this.parser,e,this.name)===null?null:z}extendMaterialParams(e,t){let n=q(this.parser,e,this.name);return n===null||(t.ior=n.ior===void 0?1.5:n.ior,t.ior===0&&(t.ior=1e3)),Promise.resolve()}},nr=class{constructor(e){this.parser=e,this.name=J.KHR_MATERIALS_SPECULAR}getMaterialType(e){return q(this.parser,e,this.name)===null?null:z}extendMaterialParams(e,t){let n=q(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];t.specularIntensity=n.specularFactor===void 0?1:n.specularFactor,n.specularTexture!==void 0&&r.push(this.parser.assignTexture(t,`specularIntensityMap`,n.specularTexture));let i=n.specularColorFactor||[1,1,1];return t.specularColor=new k().setRGB(i[0],i[1],i[2],Me),n.specularColorTexture!==void 0&&r.push(this.parser.assignTexture(t,`specularColorMap`,n.specularColorTexture,S)),Promise.all(r)}},rr=class{constructor(e){this.parser=e,this.name=J.EXT_MATERIALS_BUMP}getMaterialType(e){return q(this.parser,e,this.name)===null?null:z}extendMaterialParams(e,t){let n=q(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];return t.bumpScale=n.bumpFactor===void 0?1:n.bumpFactor,n.bumpTexture!==void 0&&r.push(this.parser.assignTexture(t,`bumpMap`,n.bumpTexture)),Promise.all(r)}},ir=class{constructor(e){this.parser=e,this.name=J.KHR_MATERIALS_ANISOTROPY}getMaterialType(e){return q(this.parser,e,this.name)===null?null:z}extendMaterialParams(e,t){let n=q(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];return n.anisotropyStrength!==void 0&&(t.anisotropy=n.anisotropyStrength),n.anisotropyRotation!==void 0&&(t.anisotropyRotation=n.anisotropyRotation),n.anisotropyTexture!==void 0&&r.push(this.parser.assignTexture(t,`anisotropyMap`,n.anisotropyTexture)),Promise.all(r)}},ar=class{constructor(e){this.parser=e,this.name=J.KHR_TEXTURE_BASISU}loadTexture(e){let t=this.parser,n=t.json,r=n.textures[e];if(!r.extensions||!r.extensions[this.name])return null;let i=r.extensions[this.name],a=t.options.ktx2Loader;if(!a){if(n.extensionsRequired&&n.extensionsRequired.indexOf(this.name)>=0)throw Error(`THREE.GLTFLoader: setKTX2Loader must be called before loading KTX2 textures`);return null}return t.loadTextureImage(e,i.source,a)}},or=class{constructor(e){this.parser=e,this.name=J.EXT_TEXTURE_WEBP}loadTexture(e){let t=this.name,n=this.parser,r=n.json,i=r.textures[e];if(!i.extensions||!i.extensions[t])return null;let a=i.extensions[t],o=r.images[a.source],s=n.textureLoader;if(o.uri){let e=n.options.manager.getHandler(o.uri);e!==null&&(s=e)}return n.loadTextureImage(e,a.source,s)}},sr=class{constructor(e){this.parser=e,this.name=J.EXT_TEXTURE_AVIF}loadTexture(e){let t=this.name,n=this.parser,r=n.json,i=r.textures[e];if(!i.extensions||!i.extensions[t])return null;let a=i.extensions[t],o=r.images[a.source],s=n.textureLoader;if(o.uri){let e=n.options.manager.getHandler(o.uri);e!==null&&(s=e)}return n.loadTextureImage(e,a.source,s)}},cr=class{constructor(e,t){this.name=t,this.parser=e}loadBufferView(e){let t=this.parser.json,n=t.bufferViews[e];if(n.extensions&&n.extensions[this.name]){let e=n.extensions[this.name],r=this.parser.getDependency(`buffer`,e.buffer),i=this.parser.options.meshoptDecoder;if(!i||!i.supported){if(t.extensionsRequired&&t.extensionsRequired.indexOf(this.name)>=0)throw Error(`THREE.GLTFLoader: setMeshoptDecoder must be called before loading compressed files`);return null}return r.then(function(t){let n=e.byteOffset||0,r=e.byteLength||0,a=e.count,o=e.byteStride,s=new Uint8Array(t,n,r);return i.decodeGltfBufferAsync?i.decodeGltfBufferAsync(a,o,s,e.mode,e.filter).then(function(e){return e.buffer}):i.ready.then(function(){let t=new ArrayBuffer(a*o);return i.decodeGltfBuffer(new Uint8Array(t),a,o,s,e.mode,e.filter),t})})}return null}},lr=class{constructor(e){this.name=J.EXT_MESH_GPU_INSTANCING,this.parser=e}createNodeMesh(e){let t=this.parser.json,n=t.nodes[e];if(!n.extensions||!n.extensions[this.name]||n.mesh===void 0)return null;let r=t.meshes[n.mesh];for(let e of r.primitives)if(e.mode!==br.TRIANGLES&&e.mode!==br.TRIANGLE_STRIP&&e.mode!==br.TRIANGLE_FAN&&e.mode!==void 0)return null;let i=n.extensions[this.name].attributes,a=[],o={};for(let e in i)a.push(this.parser.getDependency(`accessor`,i[e]).then(t=>(o[e]=t,o[e])));return a.length<1?null:(a.push(this.parser.createNodeMesh(e)),Promise.all(a).then(e=>{let t=e.pop(),n=t.isGroup?t.children:[t],r=e[0].count,i=[];for(let e of n){let t=new U,n=new H,a=new v,s=new H(1,1,1),c=new nt(e.geometry,e.material,r);for(let e=0;e<r;e++)o.TRANSLATION&&n.fromBufferAttribute(o.TRANSLATION,e),o.ROTATION&&a.fromBufferAttribute(o.ROTATION,e),o.SCALE&&s.fromBufferAttribute(o.SCALE,e),c.setMatrixAt(e,t.compose(n,a,s));let l=null;for(let e in o)if(e===`_COLOR_0`){let t=o[e];c.instanceColor=new F(t.array,t.itemSize,t.normalized)}else if(e!==`TRANSLATION`&&e!==`ROTATION`&&e!==`SCALE`){if(l===null){let e=c.geometry;l=new Le,l.name=e.name;for(let t in e.attributes)l.setAttribute(t,e.attributes[t]);for(let t in e.morphAttributes)l.morphAttributes[t]=e.morphAttributes[t];e.index!==null&&l.setIndex(e.index),l.morphTargetsRelative=e.morphTargetsRelative;for(let t of e.groups)l.addGroup(t.start,t.count,t.materialIndex);e.boundingBox!==null&&(l.boundingBox=e.boundingBox.clone()),e.boundingSphere!==null&&(l.boundingSphere=e.boundingSphere.clone()),l.drawRange.start=e.drawRange.start,l.drawRange.count=e.drawRange.count,l.userData=Object.assign({},e.userData),c.geometry=l}let t=o[e];l.setAttribute(e,new F(t.array,t.itemSize,t.normalized))}O.prototype.copy.call(c,e),this.parser.assignFinalMaterial(c),i.push(c)}return t.isGroup?(t.clear(),t.add(...i),t):i[0]}))}},ur=`glTF`,dr=12,fr={JSON:0x4e4f534a,BIN:5130562},pr=class{constructor(e){this.name=J.KHR_BINARY_GLTF,this.content=null,this.body=null;let t=new DataView(e,0,dr),n=new TextDecoder;if(this.header={magic:n.decode(new Uint8Array(e.slice(0,4))),version:t.getUint32(4,!0),length:t.getUint32(8,!0)},this.header.magic!==ur)throw Error(`THREE.GLTFLoader: Unsupported glTF-Binary header.`);if(this.header.version<2)throw Error(`THREE.GLTFLoader: Legacy binary file detected.`);let r=this.header.length-dr,i=new DataView(e,dr),a=0;for(;a<r;){let t=i.getUint32(a,!0);a+=4;let r=i.getUint32(a,!0);if(a+=4,r===fr.JSON){let r=new Uint8Array(e,dr+a,t);this.content=n.decode(r)}else if(r===fr.BIN){let n=dr+a;this.body=e.slice(n,n+t)}a+=t}if(this.content===null)throw Error(`THREE.GLTFLoader: JSON content not found.`)}},mr=class{constructor(e,t){if(!t)throw Error(`THREE.GLTFLoader: No DRACOLoader instance provided.`);this.name=J.KHR_DRACO_MESH_COMPRESSION,this.json=e,this.dracoLoader=t,this.dracoLoader.preload()}decodePrimitive(e,t){let n=this.json,r=this.dracoLoader,i=e.extensions[this.name].bufferView,a=e.extensions[this.name].attributes,o={},s={},c={};for(let e in a){let t=Tr[e]||e.toLowerCase();o[t]=a[e]}for(let t in e.attributes){let r=Tr[t]||t.toLowerCase();if(a[t]!==void 0){let i=n.accessors[e.attributes[t]];c[r]=xr[i.componentType].name,s[r]=i.normalized===!0}}return t.getDependency(`bufferView`,i).then(function(e){return new Promise(function(t,n){r.decodeDracoFile(e,function(e){for(let t in e.attributes){let n=e.attributes[t],r=s[t];r!==void 0&&(n.normalized=r)}t(e)},o,c,Me,n)})})}},hr=class{constructor(){this.name=J.KHR_TEXTURE_TRANSFORM}extendTexture(e,t){if((t.texCoord===void 0||t.texCoord===e.channel)&&t.offset===void 0&&t.rotation===void 0&&t.scale===void 0)return e;if(e=e.clone(),t.texCoord!==void 0&&(e.channel=t.texCoord),t.offset!==void 0&&e.offset.fromArray(t.offset),t.rotation!==void 0&&(e.rotation=t.rotation),t.scale!==void 0&&e.repeat.fromArray(t.scale),t.rotation!==void 0){let t=Math.cos(e.rotation),n=Math.sin(e.rotation);e.matrix.set(e.repeat.x*t,e.repeat.y*n,e.offset.x,-e.repeat.x*n,e.repeat.y*t,e.offset.y,0,0,1),e.matrixAutoUpdate=!1}return e.needsUpdate=!0,e}},gr=class{constructor(){this.name=J.KHR_MESH_QUANTIZATION}},_r=class extends Pe{constructor(e,t,n,r){super(e,t,n,r)}copySampleValue_(e){let t=this.resultBuffer,n=this.sampleValues,r=this.valueSize,i=e*r*3+r;for(let e=0;e!==r;e++)t[e]=n[i+e];return t}interpolate_(e,t,n,r){let i=this.resultBuffer,a=this.sampleValues,o=this.valueSize,s=o*2,c=o*3,l=r-t,u=(n-t)/l,d=u*u,f=d*u,p=e*c,m=p-c,h=-2*f+3*d,g=f-d,_=1-h,v=g-d+u;for(let e=0;e!==o;e++){let t=a[m+e+o],n=a[m+e+s]*l,r=a[p+e+o],c=a[p+e]*l;i[e]=_*t+v*n+h*r+g*c}return i}},vr=new v,yr=class extends _r{interpolate_(e,t,n,r){let i=super.interpolate_(e,t,n,r);return vr.fromArray(i).normalize().toArray(i),i}},br={FLOAT:5126,FLOAT_MAT3:35675,FLOAT_MAT4:35676,FLOAT_VEC2:35664,FLOAT_VEC3:35665,FLOAT_VEC4:35666,LINEAR:9729,REPEAT:10497,SAMPLER_2D:35678,POINTS:0,LINES:1,LINE_LOOP:2,LINE_STRIP:3,TRIANGLES:4,TRIANGLE_STRIP:5,TRIANGLE_FAN:6,UNSIGNED_BYTE:5121,UNSIGNED_SHORT:5123},xr={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array},Sr={9728:M,9729:De,9984:i,9985:Ue,9986:Re,9987:Ye},Cr={33071:D,33648:u,10497:w},wr={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT2:4,MAT3:9,MAT4:16},Tr={POSITION:`position`,NORMAL:`normal`,TANGENT:`tangent`,TEXCOORD_0:`uv`,TEXCOORD_1:`uv1`,TEXCOORD_2:`uv2`,TEXCOORD_3:`uv3`,COLOR_0:`color`,WEIGHTS_0:`skinWeight`,JOINTS_0:`skinIndex`},Er={scale:`scale`,translation:`position`,rotation:`quaternion`,weights:`morphTargetInfluences`},Dr={CUBICSPLINE:void 0,LINEAR:qe,STEP:ye},Or={OPAQUE:`OPAQUE`,MASK:`MASK`,BLEND:`BLEND`};function kr(e){return e.DefaultMaterial===void 0&&(e.DefaultMaterial=new f({color:0xffffff,emissive:0,metalness:1,roughness:1,transparent:!1,depthTest:!0,side:0})),e.DefaultMaterial}function Ar(e,t,n){for(let r in n.extensions)e[r]===void 0&&(t.userData.gltfExtensions=t.userData.gltfExtensions||{},t.userData.gltfExtensions[r]=n.extensions[r])}function jr(e,t){t.extras!==void 0&&(typeof t.extras==`object`?Object.assign(e.userData,t.extras):console.warn(`THREE.GLTFLoader: Ignoring primitive type .extras, `+t.extras))}function Mr(e,t,n){let r=!1,i=!1,a=!1;for(let e=0,n=t.length;e<n;e++){let n=t[e];if(n.POSITION!==void 0&&(r=!0),n.NORMAL!==void 0&&(i=!0),n.COLOR_0!==void 0&&(a=!0),r&&i&&a)break}if(!r&&!i&&!a)return Promise.resolve(e);let o=[],s=[],c=[];for(let l=0,u=t.length;l<u;l++){let u=t[l];if(r){let t=u.POSITION===void 0?e.attributes.position:n.getDependency(`accessor`,u.POSITION);o.push(t)}if(i){let t=u.NORMAL===void 0?e.attributes.normal:n.getDependency(`accessor`,u.NORMAL);s.push(t)}if(a){let t=u.COLOR_0===void 0?e.attributes.color:n.getDependency(`accessor`,u.COLOR_0);c.push(t)}}return Promise.all([Promise.all(o),Promise.all(s),Promise.all(c)]).then(function(t){let n=t[0],o=t[1],s=t[2];return r&&(e.morphAttributes.position=n),i&&(e.morphAttributes.normal=o),a&&(e.morphAttributes.color=s),e.morphTargetsRelative=!0,e})}function Nr(e,t){if(e.updateMorphTargets(),t.weights!==void 0)for(let n=0,r=t.weights.length;n<r;n++)e.morphTargetInfluences[n]=t.weights[n];if(t.extras&&Array.isArray(t.extras.targetNames)){let n=t.extras.targetNames;if(e.morphTargetInfluences.length===n.length){e.morphTargetDictionary={};for(let t=0,r=n.length;t<r;t++)e.morphTargetDictionary[n[t]]=t}else console.warn(`THREE.GLTFLoader: Invalid extras.targetNames length. Ignoring names.`)}}function Pr(e){let t,n=e.extensions&&e.extensions[J.KHR_DRACO_MESH_COMPRESSION];if(t=n?`draco:`+n.bufferView+`:`+n.indices+`:`+Fr(n.attributes):e.indices+`:`+Fr(e.attributes)+`:`+e.mode,e.targets!==void 0)for(let n=0,r=e.targets.length;n<r;n++)t+=`:`+Fr(e.targets[n]);return t}function Fr(e){let t=``,n=Object.keys(e).sort();for(let r=0,i=n.length;r<i;r++)t+=n[r]+`:`+e[n[r]]+`;`;return t}function Ir(e){switch(e){case Int8Array:return 1/127;case Uint8Array:return 1/255;case Int16Array:return 1/32767;case Uint16Array:return 1/65535;default:throw Error(`THREE.GLTFLoader: Unsupported normalized accessor component type.`)}}function Lr(e){return e.search(/\.jpe?g($|\?)/i)>0||e.search(/^data\:image\/jpeg/)===0?`image/jpeg`:e.search(/\.webp($|\?)/i)>0||e.search(/^data\:image\/webp/)===0?`image/webp`:e.search(/\.ktx2($|\?)/i)>0||e.search(/^data\:image\/ktx2/)===0?`image/ktx2`:`image/png`}var Rr=new U,zr=class{constructor(e={},t={}){this.json=e,this.extensions={},this.plugins={},this.options=t,this.cache=new Wn,this.associations=new Map,this.primitiveCache={},this.nodeCache={},this.meshCache={refs:{},uses:{}},this.cameraCache={refs:{},uses:{}},this.lightCache={refs:{},uses:{}},this.sourceCache={},this.textureCache={},this.nodeNamesUsed={};let n=!1,r=-1,i=!1,a=-1;if(typeof navigator<`u`&&navigator.userAgent!==void 0){let e=navigator.userAgent;n=/^((?!chrome|android).)*safari/i.test(e)===!0;let t=e.match(/Version\/(\d+)/);r=n&&t?parseInt(t[1],10):-1,i=e.indexOf(`Firefox`)>-1,a=i?e.match(/Firefox\/([0-9]+)\./)[1]:-1}typeof createImageBitmap>`u`||n&&r<17||i&&a<98?(this.textureLoader=new Ke(this.options.manager),this.textureLoader.setPriority(this.options.priority),this.textureLoader.setCache(this.options.cache)):(this.textureLoader=new fe(this.options.manager),this.textureLoader.setPriority(this.options.priority),this.textureLoader.setCache(this.options.cache)),this.textureLoader.setCrossOrigin(this.options.crossOrigin),this.textureLoader.setWithCredentials(this.options.withCredentials),this.textureLoader.setRequestHeader(this.options.requestHeader),this.fileLoader=new re(this.options.manager),this.fileLoader.setPriority(this.options.priority),this.fileLoader.setCache(this.options.cache),this.fileLoader.setResponseType(`arraybuffer`),(this.options.withCredentials||this.options.crossOrigin===`use-credentials`)&&this.fileLoader.setWithCredentials(!0)}setExtensions(e){this.extensions=e}setPlugins(e){this.plugins=e}parse(e,t){let n=this,r=this.json,i=this.extensions;this.cache.removeAll(),this.nodeCache={},this._invokeAll(function(e){return e._markDefs&&e._markDefs()}),Promise.all(this._invokeAll(function(e){return e.beforeRoot&&e.beforeRoot()})).then(function(){return Promise.all([n.getDependencies(`scene`),n.getDependencies(`animation`),n.getDependencies(`camera`)])}).then(function(t){let a={scene:t[0][r.scene||0],scenes:t[0],animations:t[1],cameras:t[2],asset:r.asset,parser:n,userData:{}};return Ar(i,a,r),jr(a,r),Promise.all(n._invokeAll(function(e){return e.afterRoot&&e.afterRoot(a)})).then(function(){for(let e of a.scenes)e.updateMatrixWorld();e(a)})}).catch(t)}_markDefs(){let e=this.json.nodes||[],t=this.json.skins||[],n=this.json.meshes||[];for(let n=0,r=t.length;n<r;n++){let r=t[n].joints;for(let t=0,n=r.length;t<n;t++)e[r[t]].isBone=!0}for(let t=0,r=e.length;t<r;t++){let r=e[t];r.mesh!==void 0&&(this._addNodeRef(this.meshCache,r.mesh),r.skin!==void 0&&(n[r.mesh].isSkinnedMesh=!0)),r.camera!==void 0&&this._addNodeRef(this.cameraCache,r.camera)}}_addNodeRef(e,t){t!==void 0&&(e.refs[t]===void 0&&(e.refs[t]=e.uses[t]=0),e.refs[t]++)}_getNodeRef(e,t,n){if(e.refs[t]<=1)return n;let r=n.clone(),i=(e,t)=>{let n=this.associations.get(e);n!=null&&this.associations.set(t,n);for(let[n,r]of e.children.entries())i(r,t.children[n])};return i(n,r),r.name+=`_instance_`+e.uses[t]++,r}_invokeOne(e){let t=Object.values(this.plugins);t.push(this);for(let n=0;n<t.length;n++){let r=e(t[n]);if(r)return r}return null}_invokeAll(e){let t=Object.values(this.plugins);t.unshift(this);let n=[];for(let r=0;r<t.length;r++){let i=e(t[r]);i&&n.push(i)}return n}getDependency(e,t){let n=e+`:`+t,r=this.cache.get(n);if(!r){switch(e){case`scene`:r=this.loadScene(t);break;case`node`:r=this._invokeOne(function(e){return e.loadNode&&e.loadNode(t)});break;case`mesh`:r=this._invokeOne(function(e){return e.loadMesh&&e.loadMesh(t)});break;case`accessor`:r=this.loadAccessor(t);break;case`bufferView`:r=this._invokeOne(function(e){return e.loadBufferView&&e.loadBufferView(t)});break;case`buffer`:r=this.loadBuffer(t);break;case`material`:r=this._invokeOne(function(e){return e.loadMaterial&&e.loadMaterial(t)});break;case`texture`:r=this._invokeOne(function(e){return e.loadTexture&&e.loadTexture(t)});break;case`skin`:r=this.loadSkin(t);break;case`animation`:r=this._invokeOne(function(e){return e.loadAnimation&&e.loadAnimation(t)});break;case`camera`:r=this.loadCamera(t);break;default:if(r=this._invokeOne(function(n){return n!=this&&n.getDependency&&n.getDependency(e,t)}),!r)throw Error(`Unknown type: `+e)}this.cache.add(n,r)}return r}getDependencies(e){let t=this.cache.get(e);if(!t){let n=this,r=this.json[e+(e===`mesh`?`es`:`s`)]||[];t=Promise.all(r.map(function(t,r){return n.getDependency(e,r)})),this.cache.add(e,t)}return t}loadBuffer(e){let t=this.json.buffers[e],n=this.fileLoader;if(t.type&&t.type!==`arraybuffer`)throw Error(`THREE.GLTFLoader: `+t.type+` buffer type is not supported.`);if(t.uri===void 0&&e===0)return Promise.resolve(this.extensions[J.KHR_BINARY_GLTF].body);let r=this.options;return new Promise(function(e,i){n.load(ge.resolveURL(t.uri,r.path),e,void 0,function(){i(Error(`THREE.GLTFLoader: Failed to load buffer "`+t.uri+`".`))})})}loadBufferView(e){let t=this.json.bufferViews[e];return this.getDependency(`buffer`,t.buffer).then(function(e){let n=t.byteLength||0,r=t.byteOffset||0;return e.slice(r,r+n)})}loadAccessor(e){let t=this,n=this.json,r=this.json.accessors[e];if(r.bufferView===void 0&&r.sparse===void 0){let e=wr[r.type],t=xr[r.componentType],n=r.normalized===!0,i=new t(r.count*e);return Promise.resolve(new j(i,e,n))}let i=[];return r.bufferView===void 0?i.push(null):i.push(this.getDependency(`bufferView`,r.bufferView)),r.sparse!==void 0&&(i.push(this.getDependency(`bufferView`,r.sparse.indices.bufferView)),i.push(this.getDependency(`bufferView`,r.sparse.values.bufferView))),Promise.all(i).then(function(e){let i=e[0],a=wr[r.type],o=xr[r.componentType],s=o.BYTES_PER_ELEMENT,c=s*a,l=r.byteOffset||0,u=r.bufferView===void 0?void 0:n.bufferViews[r.bufferView].byteStride,d=r.normalized===!0,f,p;if(u&&u!==c){let e=Math.floor(l/u),n=`InterleavedBuffer:`+r.bufferView+`:`+r.componentType+`:`+e+`:`+r.count,c=t.cache.get(n);c||(f=new o(i,e*u,r.count*u/s),c=new Ge(f,u/s),t.cache.add(n,c)),p=new $e(c,a,l%u/s,d)}else f=i===null?new o(r.count*a):new o(i,l,r.count*a),p=new j(f,a,d);if(r.sparse!==void 0){let t=wr.SCALAR,n=xr[r.sparse.indices.componentType],s=r.sparse.indices.byteOffset||0,c=r.sparse.values.byteOffset||0,l=new n(e[1],s,r.sparse.count*t),u=new o(e[2],c,r.sparse.count*a);i!==null&&(p=new j(p.array.slice(),p.itemSize,p.normalized)),p.normalized=!1;for(let e=0,t=l.length;e<t;e++){let t=l[e];if(p.setX(t,u[e*a]),a>=2&&p.setY(t,u[e*a+1]),a>=3&&p.setZ(t,u[e*a+2]),a>=4&&p.setW(t,u[e*a+3]),a>=5)throw Error(`THREE.GLTFLoader: Unsupported itemSize in sparse BufferAttribute.`)}p.normalized=d}return p})}loadTexture(e){let t=this.json,n=this.options,r=t.textures[e].source,i=t.images[r],a=this.textureLoader;if(i.uri){let e=n.manager.getHandler(i.uri);e!==null&&(a=e)}return this.loadTextureImage(e,r,a)}loadTextureImage(e,t,n){let r=this,i=this.json,a=i.textures[e],o=i.images[t],s=(o.uri||o.bufferView)+`:`+a.sampler;if(this.textureCache[s])return this.textureCache[s];let c=this.loadImageSource(t,n).then(function(t){t.flipY=!1,t.name=a.name||o.name||``,t.name===``&&typeof o.uri==`string`&&o.uri.startsWith(`data:image/`)===!1&&(t.name=o.uri);let n=(i.samplers||{})[a.sampler]||{};return t.magFilter=Sr[n.magFilter]||1006,t.minFilter=Sr[n.minFilter]||1008,t.wrapS=Cr[n.wrapS]||1e3,t.wrapT=Cr[n.wrapT]||1e3,t.generateMipmaps=!t.isCompressedTexture&&t.minFilter!==1003&&t.minFilter!==1006,r.associations.set(t,{textures:e}),t}).catch(function(){return null});return this.textureCache[s]=c,c}loadImageSource(e,t){let n=this,r=this.json,i=this.options;if(this.sourceCache[e]!==void 0)return this.sourceCache[e].then(e=>e.clone());let a=r.images[e],o=self.URL||self.webkitURL,s=a.uri||``,c=!1,l;if(t.isKTX2Loader===!0&&a.bufferView!==void 0)l=n.getDependency(`bufferView`,a.bufferView).then(function(e){return new Promise(function(n,r){t.parse(e,n,r)})});else{if(a.bufferView!==void 0)s=n.getDependency(`bufferView`,a.bufferView).then(function(e){c=!0;let t=new Blob([e],{type:a.mimeType});return s=o.createObjectURL(t),s});else if(a.uri===void 0)throw Error(`THREE.GLTFLoader: Image `+e+` is missing URI and bufferView`);l=Promise.resolve(s).then(function(e){return new Promise(function(n,r){let a=n;t.isImageBitmapLoader===!0&&(a=function(e){let t=new ve(e);t.needsUpdate=!0,n(t)}),t.load(ge.resolveURL(e,i.path),a,void 0,r)})})}let u=l.then(function(e){return c===!0&&o.revokeObjectURL(s),jr(e,a),e.userData.mimeType=a.mimeType||Lr(a.uri),e}).catch(function(e){throw console.error(`THREE.GLTFLoader: Couldn't load texture`,s),e});return this.sourceCache[e]=u,u}assignTexture(e,t,n,r){let i=this;return this.getDependency(`texture`,n.index).then(function(a){if(!a)return null;if(n.texCoord!==void 0&&n.texCoord>0&&(a=a.clone(),a.channel=n.texCoord),i.extensions[J.KHR_TEXTURE_TRANSFORM]){let e=n.extensions===void 0?void 0:n.extensions[J.KHR_TEXTURE_TRANSFORM];if(e){let t=i.associations.get(a);a=i.extensions[J.KHR_TEXTURE_TRANSFORM].extendTexture(a,e),i.associations.set(a,t)}}return r!==void 0&&(a.colorSpace=r),e[t]=a,a})}assignFinalMaterial(e){let t=e.geometry,n=e.material,r=t.attributes.tangent===void 0,i=t.attributes.color!==void 0,a=t.attributes.normal===void 0;if(e.isPoints){let e=`PointsMaterial:`+n.uuid,t=this.cache.get(e);t||(t=new o,ut.prototype.copy.call(t,n),t.color.copy(n.color),t.map=n.map,t.sizeAttenuation=!1,this.cache.add(e,t)),n=t}else if(e.isLine){let e=`LineBasicMaterial:`+n.uuid,t=this.cache.get(e);t||(t=new Be,ut.prototype.copy.call(t,n),t.color.copy(n.color),t.map=n.map,this.cache.add(e,t)),n=t}if(r||i||a){let e=`ClonedMaterial:`+n.uuid+`:`;r&&(e+=`derivative-tangents:`),i&&(e+=`vertex-colors:`),a&&(e+=`flat-shading:`);let t=this.cache.get(e);t||(t=n.clone(),i&&(t.vertexColors=!0),a&&(t.flatShading=!0),r&&(t.normalScale&&(t.normalScale.y*=-1),t.clearcoatNormalScale&&(t.clearcoatNormalScale.y*=-1)),this.cache.add(e,t),this.associations.set(t,this.associations.get(n))),n=t}e.material=n}getMaterialType(){return f}loadMaterial(e){let t=this,n=this.json,r=this.extensions,i=n.materials[e],a,o={},s=i.extensions||{},l=[];if(s[J.KHR_MATERIALS_UNLIT]){let e=r[J.KHR_MATERIALS_UNLIT];a=e.getMaterialType(),l.push(e.extendParams(o,i,t))}else{let n=i.pbrMetallicRoughness||{};if(o.color=new k(1,1,1),o.opacity=1,Array.isArray(n.baseColorFactor)){let e=n.baseColorFactor;o.color.setRGB(e[0],e[1],e[2],Me),o.opacity=e[3]}n.baseColorTexture!==void 0&&l.push(t.assignTexture(o,`map`,n.baseColorTexture,S)),o.metalness=n.metallicFactor===void 0?1:n.metallicFactor,o.roughness=n.roughnessFactor===void 0?1:n.roughnessFactor,n.metallicRoughnessTexture!==void 0&&(l.push(t.assignTexture(o,`metalnessMap`,n.metallicRoughnessTexture)),l.push(t.assignTexture(o,`roughnessMap`,n.metallicRoughnessTexture))),a=this._invokeOne(function(t){return t.getMaterialType&&t.getMaterialType(e)}),l.push(Promise.all(this._invokeAll(function(t){return t.extendMaterialParams&&t.extendMaterialParams(e,o)})))}i.doubleSided===!0&&(o.side=2);let u=i.alphaMode||Or.OPAQUE;if(u===Or.BLEND?(o.transparent=!0,o.depthWrite=!1):(o.transparent=!1,u===Or.MASK&&(o.alphaTest=i.alphaCutoff===void 0?.5:i.alphaCutoff)),i.normalTexture!==void 0&&a!==c&&(l.push(t.assignTexture(o,`normalMap`,i.normalTexture)),o.normalScale=new V(1,1),i.normalTexture.scale!==void 0)){let e=i.normalTexture.scale;o.normalScale.set(e,e)}if(i.occlusionTexture!==void 0&&a!==c&&(l.push(t.assignTexture(o,`aoMap`,i.occlusionTexture)),i.occlusionTexture.strength!==void 0&&(o.aoMapIntensity=i.occlusionTexture.strength)),i.emissiveFactor!==void 0&&a!==c){let e=i.emissiveFactor;o.emissive=new k().setRGB(e[0],e[1],e[2],Me)}return i.emissiveTexture!==void 0&&a!==c&&l.push(t.assignTexture(o,`emissiveMap`,i.emissiveTexture,S)),Promise.all(l).then(function(){let n=new a(o);return i.name&&(n.name=i.name),jr(n,i),t.associations.set(n,{materials:e}),i.extensions&&Ar(r,n,i),n})}createUniqueName(e){let t=oe.sanitizeNodeName(e||``);return t in this.nodeNamesUsed?t+`_`+ ++this.nodeNamesUsed[t]:(this.nodeNamesUsed[t]=0,t)}loadGeometries(e){let t=this,n=this.extensions,r=this.primitiveCache;function i(e){return n[J.KHR_DRACO_MESH_COMPRESSION].decodePrimitive(e,t).then(function(n){return Vr(n,e,t)})}let a=[];for(let n=0,o=e.length;n<o;n++){let o=e[n],s=Pr(o),c=r[s];if(c)a.push(c.promise);else{let e;e=o.extensions&&o.extensions[J.KHR_DRACO_MESH_COMPRESSION]?i(o):Vr(new Le,o,t),o.mode===br.TRIANGLE_STRIP?e=e.then(e=>Bn(e,1)):o.mode===br.TRIANGLE_FAN&&(e=e.then(e=>Bn(e,2))),r[s]={primitive:o,promise:e},a.push(e)}}return Promise.all(a)}loadMesh(e){let t=this,n=this.json,r=this.extensions,i=n.meshes[e],a=i.primitives,o=[];for(let e=0,t=a.length;e<t;e++){let t=a[e].material===void 0?kr(this.cache):this.getDependency(`material`,a[e].material);o.push(t)}return o.push(t.loadGeometries(a)),Promise.all(o).then(async function(n){let o=n.slice(0,n.length-1),s=n[n.length-1],c=[];for(let n=0,l=s.length;n<l;n++){let l=s[n],u=a[n],d,f=o[n];if(u.mode===br.TRIANGLES||u.mode===br.TRIANGLE_STRIP||u.mode===br.TRIANGLE_FAN||u.mode===void 0){let e=i.isSkinnedMesh===!0,t=l.hasAttribute(`skinIndex`)&&l.hasAttribute(`skinWeight`);e&&t===!1&&console.warn(`THREE.GLTFLoader: Missing skinIndex or skinWeight attributes. Skinning disabled.`),d=e&&t?new tt(l,f):new R(l,f),d.isSkinnedMesh===!0&&d.normalizeSkinWeights()}else if(u.mode===br.LINES)d=new we(l,f);else if(u.mode===br.LINE_STRIP)d=new et(l,f);else if(u.mode===br.LINE_LOOP)d=new it(l,f);else if(u.mode===br.POINTS)d=new ft(l,f);else throw Error(`THREE.GLTFLoader: Primitive mode unsupported: `+u.mode);Object.keys(d.geometry.morphAttributes).length>0&&Nr(d,i),d.name=t.createUniqueName(i.name||`mesh_`+e),jr(d,i),u.extensions&&Ar(r,d,u),t.assignFinalMaterial(d),c.push(d)}for(let n=0,r=c.length;n<r;n++)t.associations.set(c[n],{meshes:e,primitives:n});if(c.length===1)return i.extensions&&Ar(r,c[0],i),c[0];let l=new x;i.extensions&&Ar(r,l,i),t.associations.set(l,{meshes:e});for(let e=0,t=c.length;e<t;e++)l.add(c[e]);return l})}loadCamera(e){let t,n=this.json.cameras[e],r=n[n.type];if(!r)console.warn(`THREE.GLTFLoader: Missing camera parameters.`);else return n.type===`perspective`?t=new m(xe.radToDeg(r.yfov),r.aspectRatio||1,r.znear||1,r.zfar||2e6):n.type===`orthographic`&&(t=new A(-r.xmag,r.xmag,r.ymag,-r.ymag,r.znear,r.zfar)),n.name&&(t.name=this.createUniqueName(n.name)),jr(t,n),Promise.resolve(t)}loadSkin(e){let t=this.json.skins[e],n=[];for(let e=0,r=t.joints.length;e<r;e++)n.push(this._loadNodeShallow(t.joints[e]));return t.inverseBindMatrices===void 0?n.push(null):n.push(this.getDependency(`accessor`,t.inverseBindMatrices)),Promise.all(n).then(function(e){let n=e.pop(),r=e,i=[],a=[];for(let e=0,o=r.length;e<o;e++){let o=r[e];if(o){i.push(o);let t=new U;n!==null&&t.fromArray(n.array,e*16),a.push(t)}else console.warn(`THREE.GLTFLoader: Joint "%s" could not be found.`,t.joints[e])}return new Te(i,a)})}loadAnimation(e){let t=this.json,n=this,r=t.animations[e],i=r.name?r.name:`animation_`+e,a=[],o=[],s=[],c=[],l=[];for(let e=0,t=r.channels.length;e<t;e++){let t=r.channels[e],n=r.samplers[t.sampler],i=t.target,u=i.node,d=r.parameters===void 0?n.input:r.parameters[n.input],f=r.parameters===void 0?n.output:r.parameters[n.output];i.node!==void 0&&(a.push(this.getDependency(`node`,u)),o.push(this.getDependency(`accessor`,d)),s.push(this.getDependency(`accessor`,f)),c.push(n),l.push(i))}return Promise.all([Promise.all(a),Promise.all(o),Promise.all(s),Promise.all(c),Promise.all(l)]).then(function(e){let t=e[0],a=e[1],o=e[2],s=e[3],c=e[4],l=[];for(let e=0,r=t.length;e<r;e++){let r=t[e],i=a[e],u=o[e],d=s[e],f=c[e];if(r===void 0)continue;r.updateMatrix&&r.updateMatrix();let p=n._createAnimationTracks(r,i,u,d,f);if(p)for(let e=0;e<p.length;e++)l.push(p[e])}let u=new st(i,void 0,l);return jr(u,r),u})}createNodeMesh(e){let t=this.json,n=this,r=t.nodes[e];return r.mesh===void 0?null:n.getDependency(`mesh`,r.mesh).then(function(e){let t=n._getNodeRef(n.meshCache,r.mesh,e);return r.weights!==void 0&&t.traverse(function(e){if(e.isMesh)for(let t=0,n=r.weights.length;t<n;t++)e.morphTargetInfluences[t]=r.weights[t]}),t})}loadNode(e){let t=this.json,n=this,r=t.nodes[e],i=n._loadNodeShallow(e),a=[],o=r.children||[];for(let e=0,t=o.length;e<t;e++)a.push(n.getDependency(`node`,o[e]));let s=r.skin===void 0?Promise.resolve(null):n.getDependency(`skin`,r.skin);return Promise.all([i,Promise.all(a),s]).then(function(e){let t=e[0],n=e[1],r=e[2];r!==null&&t.traverse(function(e){e.isSkinnedMesh&&e.bind(r,Rr)});for(let e=0,r=n.length;e<r;e++)t.add(n[e]);if(t.userData.pivot!==void 0&&n.length>0){let e=t.userData.pivot,r=n[0];t.pivot=new H().fromArray(e),t.position.x-=e[0],t.position.y-=e[1],t.position.z-=e[2],r.position.set(0,0,0),delete t.userData.pivot}return t})}_loadNodeShallow(e){let t=this.json,n=this.extensions,r=this;if(this.nodeCache[e]!==void 0)return this.nodeCache[e];let i=t.nodes[e],a=i.name?r.createUniqueName(i.name):``,o=[],s=r._invokeOne(function(t){return t.createNodeMesh&&t.createNodeMesh(e)});return s&&o.push(s),i.camera!==void 0&&o.push(r.getDependency(`camera`,i.camera).then(function(e){return r._getNodeRef(r.cameraCache,i.camera,e)})),r._invokeAll(function(t){return t.createNodeAttachment&&t.createNodeAttachment(e)}).forEach(function(e){o.push(e)}),this.nodeCache[e]=Promise.all(o).then(function(t){let o;if(o=i.isBone===!0?new ne:t.length>1?new x:t.length===1?t[0]:new O,o!==t[0])for(let e=0,n=t.length;e<n;e++)o.add(t[e]);if(i.name&&(o.userData.name=i.name,o.name=a),jr(o,i),i.extensions&&Ar(n,o,i),i.matrix!==void 0){let e=new U;e.fromArray(i.matrix),o.applyMatrix4(e)}else i.translation!==void 0&&o.position.fromArray(i.translation),i.rotation!==void 0&&o.quaternion.fromArray(i.rotation),i.scale!==void 0&&o.scale.fromArray(i.scale);if(!r.associations.has(o))r.associations.set(o,{});else if(i.mesh!==void 0&&r.meshCache.refs[i.mesh]>1){let e=r.associations.get(o);r.associations.set(o,{...e})}return r.associations.get(o).nodes=e,o}),this.nodeCache[e]}loadScene(e){let t=this.extensions,n=this.json.scenes[e],r=this,i=new x;n.name&&(i.name=r.createUniqueName(n.name)),jr(i,n),n.extensions&&Ar(t,i,n);let a=n.nodes||[],o=[];for(let e=0,t=a.length;e<t;e++)o.push(r.getDependency(`node`,a[e]));return Promise.all(o).then(function(e){for(let t=0,n=e.length;t<n;t++){let n=e[t];n.parent===null?i.add(n):i.add(Vn(n))}return r.associations=(e=>{let t=new Map;for(let[e,n]of r.associations)(e instanceof ut||e instanceof ve)&&t.set(e,n);return e.traverse(e=>{let n=r.associations.get(e);n!=null&&t.set(e,n)}),t})(i),i})}_createAnimationTracks(e,t,n,r,i){let a=[],o=e.name?e.name:e.uuid,s=[];function c(e){e.morphTargetInfluences&&s.push(e.name?e.name:e.uuid)}Er[i.path]===Er.weights?(c(e),e.isGroup&&e.children.forEach(c)):s.push(o);let l;switch(Er[i.path]){case Er.weights:l=Ie;break;case Er.rotation:l=ie;break;case Er.translation:case Er.scale:l=He;break;default:l=n.itemSize===1?Ie:He}let u=r.interpolation===void 0?qe:Dr[r.interpolation],d=this._getArrayFromAccessor(n);for(let e=0,n=s.length;e<n;e++){let n=new l(s[e]+`.`+Er[i.path],t.array,d,u);r.interpolation===`CUBICSPLINE`&&this._createCubicSplineTrackInterpolant(n),a.push(n)}return a}_getArrayFromAccessor(e){let t=e.array;if(e.normalized){let e=Ir(t.constructor),n=new Float32Array(t.length);for(let r=0,i=t.length;r<i;r++)n[r]=t[r]*e;t=n}return t}_createCubicSplineTrackInterpolant(e){e.createInterpolant=function(e){return new(this instanceof ie?yr:_r)(this.times,this.values,this.getValueSize()/3,e)},e.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline=!0}};function Br(e,t,n){let r=t.attributes,i=new d;if(r.POSITION!==void 0){let e=n.json.accessors[r.POSITION],t=e.min,a=e.max;if(t!==void 0&&a!==void 0){if(i.set(new H(t[0],t[1],t[2]),new H(a[0],a[1],a[2])),e.normalized){let t=Ir(xr[e.componentType]);i.min.multiplyScalar(t),i.max.multiplyScalar(t)}}else{console.warn(`THREE.GLTFLoader: Missing min/max properties for accessor POSITION.`);return}}else return;let a=t.targets;if(a!==void 0){let e=new H,t=new H;for(let r=0,i=a.length;r<i;r++){let i=a[r];if(i.POSITION!==void 0){let r=n.json.accessors[i.POSITION],a=r.min,o=r.max;if(a!==void 0&&o!==void 0){if(t.setX(Math.max(Math.abs(a[0]),Math.abs(o[0]))),t.setY(Math.max(Math.abs(a[1]),Math.abs(o[1]))),t.setZ(Math.max(Math.abs(a[2]),Math.abs(o[2]))),r.normalized){let e=Ir(xr[r.componentType]);t.multiplyScalar(e)}e.max(t)}else console.warn(`THREE.GLTFLoader: Missing min/max properties for accessor POSITION.`)}}i.expandByVector(e)}e.boundingBox=i;let o=new We;i.getCenter(o.center),o.radius=i.min.distanceTo(i.max)/2,e.boundingSphere=o}function Vr(e,t,n){let r=t.attributes,i=[];function a(t,r){return n.getDependency(`accessor`,t).then(function(t){e.setAttribute(r,t)})}for(let t in r){let n=Tr[t]||t.toLowerCase();n in e.attributes||i.push(a(r[t],n))}if(t.indices!==void 0&&!e.index){let r=n.getDependency(`accessor`,t.indices).then(function(t){e.setIndex(t)});i.push(r)}return N.workingColorSpace!==`srgb-linear`&&`COLOR_0`in r&&console.warn(`THREE.GLTFLoader: Converting vertex colors from "srgb-linear" to "${N.workingColorSpace}" not supported.`),jr(e,t),Br(e,t,n),Promise.all(i).then(function(){return t.targets===void 0?e:Mr(e,t.targets,n)})}var Hr=(function(){var e=`b9H79Tebbbe8Fv9Gbb9Gvuuuuueu9Giuuub9Geueu9Giuuueuixkbeeeddddillviebeoweuecj:Gdkr;Neqo9TW9T9VV95dbH9F9F939H79T9F9J9H229F9Jt9VV7bb8A9TW79O9V9Wt9F9KW9J9V9KW9wWVtW949c919M9MWVbeY9TW79O9V9Wt9F9KW9J9V9KW69U9KW949c919M9MWVbdE9TW79O9V9Wt9F9KW9J9V9KW69U9KW949tWG91W9U9JWbiL9TW79O9V9Wt9F9KW9J9V9KWS9P2tWV9p9JtblK9TW79O9V9Wt9F9KW9J9V9KWS9P2tWV9r919HtbvL9TW79O9V9Wt9F9KW9J9V9KWS9P2tWVT949WboY9TW79O9V9Wt9F9KW9J9V9KWS9P2tWVJ9V29VVbrl79IV9Rbwq:VZkdbk:XYi5ud9:du8Jjjjjbcj;kb9Rgv8Kjjjjbc9:hodnalTmbcuhoaiRbbgrc;WeGc:Ge9hmbarcsGgwce0mbc9:hoalcufadcd4cbawEgDadfgrcKcaawEgqaraq0Egk6mbaicefhxcj;abad9Uc;WFbGcjdadca0EhmaialfgPar9Rgoadfhsavaoadz:jjjjbgzceVhHcbhOdndninaeaO9nmeaPax9RaD6mdamaeaO9RaOamfgoae6EgAcsfglc9WGhCabaOad2fhXaAcethQaxaDfhiaOaeaoaeao6E9RhLalcl4cifcd4hKazcj;cbfaAfhYcbh8AazcjdfhEaHh3incbh5dnawTmbaxa8Acd4fRbbh5kcbh8Eazcj;cbfhqinaih8Fdndndndna5a8Ecet4ciGgoc9:fPdebdkaPa8F9RaA6mrazcj;cbfa8EaA2fa8FaAz:jjjjb8Aa8FaAfhixdkazcj;cbfa8EaA2fcbaAz:kjjjb8Aa8FhixekaPa8F9RaK6mva8FaKfhidnaCTmbaPai9RcK6mbaocdtc:q:G:cjbfcj:G:cjbawEhaczhrcbhlinargoc9Wfghaqfhrdndndndndndnaaa8Fahco4fRbbalcoG4ciGcdtfydbPDbedvivvvlvkar9cb83bwar9cb83bbxlkarcbaiRbdai8Xbb9c:c:qj:bw9:9c:q;c1:I1e:d9c:b:c:e1z9:gg9cjjjjjz:dg8J9qE86bbaqaofgrcGfcbaicdfa8J9c8N1:NfghRbbag9cjjjjjw:dg8J9qE86bbarcVfcbaha8J9c8M1:NfghRbbag9cjjjjjl:dg8J9qE86bbarc7fcbaha8J9c8L1:NfghRbbag9cjjjjjd:dg8J9qE86bbarctfcbaha8J9c8K1:NfghRbbag9cjjjjje:dg8J9qE86bbarc91fcbaha8J9c8J1:NfghRbbag9cjjjj;ab:dg8J9qE86bbarc4fcbaha8J9cg1:NfghRbbag9cjjjja:dg8J9qE86bbarc93fcbaha8J9ch1:NfghRbbag9cjjjjz:dgg9qE86bbarc94fcbahag9ca1:NfghRbbai8Xbe9c:c:qj:bw9:9c:q;c1:I1e:d9c:b:c:e1z9:gg9cjjjjjz:dg8J9qE86bbarc95fcbaha8J9c8N1:NfgiRbbag9cjjjjjw:dg8J9qE86bbarc96fcbaia8J9c8M1:NfgiRbbag9cjjjjjl:dg8J9qE86bbarc97fcbaia8J9c8L1:NfgiRbbag9cjjjjjd:dg8J9qE86bbarc98fcbaia8J9c8K1:NfgiRbbag9cjjjjje:dg8J9qE86bbarc99fcbaia8J9c8J1:NfgiRbbag9cjjjj;ab:dg8J9qE86bbarc9:fcbaia8J9cg1:NfgiRbbag9cjjjja:dg8J9qE86bbarcufcbaia8J9ch1:NfgiRbbag9cjjjjz:dgg9qE86bbaiag9ca1:NfhixikaraiRblaiRbbghco4g8Ka8KciSg8KE86bbaqaofgrcGfaiclfa8Kfg8KRbbahcl4ciGg8La8LciSg8LE86bbarcVfa8Ka8Lfg8KRbbahcd4ciGg8La8LciSg8LE86bbarc7fa8Ka8Lfg8KRbbahciGghahciSghE86bbarctfa8Kahfg8KRbbaiRbeghco4g8La8LciSg8LE86bbarc91fa8Ka8Lfg8KRbbahcl4ciGg8La8LciSg8LE86bbarc4fa8Ka8Lfg8KRbbahcd4ciGg8La8LciSg8LE86bbarc93fa8Ka8Lfg8KRbbahciGghahciSghE86bbarc94fa8Kahfg8KRbbaiRbdghco4g8La8LciSg8LE86bbarc95fa8Ka8Lfg8KRbbahcl4ciGg8La8LciSg8LE86bbarc96fa8Ka8Lfg8KRbbahcd4ciGg8La8LciSg8LE86bbarc97fa8Ka8Lfg8KRbbahciGghahciSghE86bbarc98fa8KahfghRbbaiRbigico4g8Ka8KciSg8KE86bbarc99faha8KfghRbbaicl4ciGg8Ka8KciSg8KE86bbarc9:faha8KfghRbbaicd4ciGg8Ka8KciSg8KE86bbarcufaha8KfgrRbbaiciGgiaiciSgiE86bbaraifhixdkaraiRbwaiRbbghcl4g8Ka8KcsSg8KE86bbaqaofgrcGfaicwfa8Kfg8KRbbahcsGghahcsSghE86bbarcVfa8KahfghRbbaiRbeg8Kcl4g8La8LcsSg8LE86bbarc7faha8LfghRbba8KcsGg8Ka8KcsSg8KE86bbarctfaha8KfghRbbaiRbdg8Kcl4g8La8LcsSg8LE86bbarc91faha8LfghRbba8KcsGg8Ka8KcsSg8KE86bbarc4faha8KfghRbbaiRbig8Kcl4g8La8LcsSg8LE86bbarc93faha8LfghRbba8KcsGg8Ka8KcsSg8KE86bbarc94faha8KfghRbbaiRblg8Kcl4g8La8LcsSg8LE86bbarc95faha8LfghRbba8KcsGg8Ka8KcsSg8KE86bbarc96faha8KfghRbbaiRbvg8Kcl4g8La8LcsSg8LE86bbarc97faha8LfghRbba8KcsGg8Ka8KcsSg8KE86bbarc98faha8KfghRbbaiRbog8Kcl4g8La8LcsSg8LE86bbarc99faha8LfghRbba8KcsGg8Ka8KcsSg8KE86bbarc9:faha8KfghRbbaiRbrgicl4g8Ka8KcsSg8KE86bbarcufaha8KfgrRbbaicsGgiaicsSgiE86bbaraifhixekarai8Pbw83bwarai8Pbb83bbaiczfhikdnaoaC9pmbalcdfhlaoczfhraPai9RcL0mekkaoaC6moaimexokaCmva8FTmvkaqaAfhqa8Ecefg8Ecl9hmbkdndndndnawTmbasa8Acd4fRbbgociGPlbedrbkaATmdaza8Afh8Fazcj;cbfhhcbh8EaEhaina8FRbbhraahocbhlinaoahalfRbbgqce4cbaqceG9R7arfgr86bbaoadfhoaAalcefgl9hmbkaacefhaa8Fcefh8FahaAfhha8Ecefg8Ecl9hmbxikkaATmeaza8Afhaazcj;cbfhhcbhoceh8EaYh8FinaEaofhlaa8Vbbhrcbhoinala8FaofRbbcwtahaofRbbgqVc;:FiGce4cbaqceG9R7arfgr87bbaladfhlaLaocefgofmbka8FaQfh8FcdhoaacdfhaahaQfhha8EceGhlcbh8EalmbxdkkaATmbaocl4h8Eaza8AfRbbhqcwhoa3hlinalRbbaotaqVhqalcefhlaocwfgoca9hmbkcbhhaEh8FaYhainazcj;cbfahfRbbhrcwhoaahlinalRbbaotarVhralaAfhlaocwfgoca9hmbkara8E94aq7hqcbhoa8Fhlinalaqao486bbalcefhlaocwfgoca9hmbka8Fadfh8FaacefhaahcefghaA9hmbkkaEclfhEa3clfh3a8Aclfg8Aad6mbkaXazcjdfaAad2z:jjjjb8AazazcjdfaAcufad2fadz:jjjjb8AaAaOfhOaihxaimbkc9:hoxdkcbc99aPax9RakSEhoxekc9:hokavcj;kbf8Kjjjjbaok:ysezu8Jjjjjbc;ae9Rgv8Kjjjjbc9:hodnalaeci9UgrcHf6mbcuhoaiRbbgwc;WeGc;Ge9hmbawcsGgDce0mbavc;abfcFecjez:kjjjb8Aav9cu83iUav9cu83i8Wav9cu83iyav9cu83iaav9cu83iKav9cu83izav9cu83iwav9cu83ibaialfc9WfhqaicefgwarfhldnaeTmbcmcsaDceSEhkcbhxcbhmcbhrcbhicbhoindnalaq9nmbc9:hoxikdndnawRbbgDc;Ve0mbavc;abfaoaDcu7gPcl4fcsGcitfgsydlhzasydbhHdndnaDcsGgsak9pmbavaiaPfcsGcdtfydbaxasEhDaxasTgOfhxxekdndnascsSmbcehOasc987asamffcefhDxekalcefhDal8SbbgscFeGhPdndnascu9mmbaDhlxekalcvfhlaPcFbGhPcrhsdninaD8SbbgOcFbGastaPVhPaOcu9kmeaDcefhDascrfgsc8J9hmbxdkkaDcefhlkcehOaPce4cbaPceG9R7amfhDkaDhmkavc;abfaocitfgsaDBdbasazBdlavaicdtfaDBdbavc;abfaocefcsGcitfgsaHBdbasaDBdlaocdfhoaOaifhidnadcd9hmbabarcetfgsaH87ebasclfaD87ebascdfaz87ebxdkabarcdtfgsaHBdbascwfaDBdbasclfazBdbxekdnaDcpe0mbavaiaqaDcsGfRbbgscl4gP9RcsGcdtfydbaxcefgOaPEhDavaias9RcsGcdtfydbaOaPTgzfgOascsGgPEhsaPThPdndnadcd9hmbabarcetfgHax87ebaHclfas87ebaHcdfaD87ebxekabarcdtfgHaxBdbaHcwfasBdbaHclfaDBdbkavaicdtfaxBdbavc;abfaocitfgHaDBdbaHaxBdlavaicefgicsGcdtfaDBdbavc;abfaocefcsGcitfgHasBdbaHaDBdlavaiazfgicsGcdtfasBdbavc;abfaocdfcsGcitfgDaxBdbaDasBdlaocifhoaiaPfhiaOaPfhxxekaxcbalRbbgsEgHaDc;:eSgDfhOascsGhAdndnascl4gCmbaOcefhzxekaOhzavaiaC9RcsGcdtfydbhOkdndnaAmbazcefhxxekazhxavaias9RcsGcdtfydbhzkdndnaDTmbalcefhDxekalcdfhDal8SbegPcFeGhsdnaPcu9kmbalcofhHascFbGhscrhldninaD8SbbgPcFbGaltasVhsaPcu9kmeaDcefhDalcrfglc8J9hmbkaHhDxekaDcefhDkasce4cbasceG9R7amfgmhHkdndnaCcsSmbaDhsxekaDcefhsaD8SbbglcFeGhPdnalcu9kmbaDcvfhOaPcFbGhPcrhldninas8SbbgDcFbGaltaPVhPaDcu9kmeascefhsalcrfglc8J9hmbkaOhsxekascefhskaPce4cbaPceG9R7amfgmhOkdndnaAcsSmbashlxekascefhlas8SbbgDcFeGhPdnaDcu9kmbascvfhzaPcFbGhPcrhDdninal8SbbgscFbGaDtaPVhPascu9kmealcefhlaDcrfgDc8J9hmbkazhlxekalcefhlkaPce4cbaPceG9R7amfgmhzkdndnadcd9hmbabarcetfgDaH87ebaDclfaz87ebaDcdfaO87ebxekabarcdtfgDaHBdbaDcwfazBdbaDclfaOBdbkavc;abfaocitfgDaOBdbaDaHBdlavaicdtfaHBdbavc;abfaocefcsGcitfgDazBdbaDaOBdlavaicefgicsGcdtfaOBdbavc;abfaocdfcsGcitfgDaHBdbaDazBdlavaiaCTaCcsSVfgicsGcdtfazBdbaiaATaAcsSVfhiaocifhokawcefhwaocsGhoaicsGhiarcifgrae6mbkkcbc99alaqSEhokavc;aef8Kjjjjbaok:clevu8Jjjjjbcz9Rhvdnalaecvf9pmbc9:skdnaiRbbc;:eGc;qeSmbcuskav9cb83iwaicefhoaialfc98fhrdnaeTmbdnadcdSmbcbhwindnaoar6mbc9:skaocefhlao8SbbgicFeGhddndnaicu9mmbalhoxekaocvfhoadcFbGhdcrhidninal8SbbgDcFbGaitadVhdaDcu9kmealcefhlaicrfgic8J9hmbxdkkalcefhokabawcdtfadc8Etc8F91adcd47avcwfadceGcdtVglydbfgiBdbalaiBdbawcefgwae9hmbxdkkcbhwindnaoar6mbc9:skaocefhlao8SbbgicFeGhddndnaicu9mmbalhoxekaocvfhoadcFbGhdcrhidninal8SbbgDcFbGaitadVhdaDcu9kmealcefhlaicrfgic8J9hmbxdkkalcefhokabawcetfadc8Etc8F91adcd47avcwfadceGcdtVglydbfgi87ebalaiBdbawcefgwae9hmbkkcbc99aoarSEk:Lvoeue99dud99eud99dndnadcl9hmbaeTmeindndnabcdfgd8Sbb:Yab8Sbbgi:Ygl:l:tabcefgv8Sbbgo:Ygr:l:tgwJbb;:9cawawNJbbbbawawJbbbb9GgDEgq:mgkaqaicb9iEalMgwawNakaqaocb9iEarMgqaqNMM:r:vglNJbbbZJbbb:;aDEMgr:lJbbb9p9DTmbar:Ohixekcjjjj94hikadai86bbdndnaqalNJbbbZJbbb:;aqJbbbb9GEMgq:lJbbb9p9DTmbaq:Ohdxekcjjjj94hdkavad86bbdndnawalNJbbbZJbbb:;awJbbbb9GEMgw:lJbbb9p9DTmbaw:Ohdxekcjjjj94hdkabad86bbabclfhbaecufgembxdkkaeTmbindndnabclfgd8Ueb:Yab8Uebgi:Ygl:l:tabcdfgv8Uebgo:Ygr:l:tgwJb;:FSawawNJbbbbawawJbbbb9GgDEgq:mgkaqaicb9iEalMgwawNakaqaocb9iEarMgqaqNMM:r:vglNJbbbZJbbb:;aDEMgr:lJbbb9p9DTmbar:Ohixekcjjjj94hikadai87ebdndnaqalNJbbbZJbbb:;aqJbbbb9GEMgq:lJbbb9p9DTmbaq:Ohdxekcjjjj94hdkavad87ebdndnawalNJbbbZJbbb:;awJbbbb9GEMgw:lJbbb9p9DTmbaw:Ohdxekcjjjj94hdkabad87ebabcwfhbaecufgembkkk:4ioiue99dud99dud99dnaeTmbcbhiabhlindndnal8Uebgv:YgoJ:ji:1Salcof8UebgrciVgw:Y:vgDNJbbbZJbbb:;avcu9kEMgq:lJbbb9p9DTmbaq:Ohkxekcjjjj94hkkalclf8Uebhvalcdf8UebhxalarcefciGcetfak87ebdndnax:YgqaDNJbbbZJbbb:;axcu9kEMgm:lJbbb9p9DTmbam:Ohxxekcjjjj94hxkabaiarciGgkfcd7cetfax87ebdndnav:YgmaDNJbbbZJbbb:;avcu9kEMgP:lJbbb9p9DTmbaP:Ohvxekcjjjj94hvkalarcufciGcetfav87ebdndnawaw2:ZgPaPMaoaoN:taqaqN:tamamN:tgoJbbbbaoJbbbb9GE:raDNJbbbZMgD:lJbbb9p9DTmbaD:Ohrxekcjjjj94hrkalakcetfar87ebalcwfhlaiclfhiaecufgembkkk9mbdnadcd4ae2gdTmbinababydbgecwtcw91:Yaece91cjjj98Gcjjj;8if::NUdbabclfhbadcufgdmbkkk:Tvirud99eudndnadcl9hmbaeTmeindndnabRbbgiabcefgl8Sbbgvabcdfgo8Sbbgrf9R:YJbbuJabcifgwRbbgdce4adVgDcd4aDVgDcl4aDVgD:Z:vgqNJbbbZMgk:lJbbb9p9DTmbak:Ohxxekcjjjj94hxkaoax86bbdndnaraif:YaqNJbbbZMgk:lJbbb9p9DTmbak:Ohoxekcjjjj94hokalao86bbdndnavaifar9R:YaqNJbbbZMgk:lJbbb9p9DTmbak:Ohixekcjjjj94hikabai86bbdndnaDadcetGadceGV:ZaqNJbbbZMgq:lJbbb9p9DTmbaq:Ohdxekcjjjj94hdkawad86bbabclfhbaecufgembxdkkaeTmbindndnab8Vebgiabcdfgl8Uebgvabclfgo8Uebgrf9R:YJbFu9habcofgw8Vebgdce4adVgDcd4aDVgDcl4aDVgDcw4aDVgD:Z:vgqNJbbbZMgk:lJbbb9p9DTmbak:Ohxxekcjjjj94hxkaoax87ebdndnaraif:YaqNJbbbZMgk:lJbbb9p9DTmbak:Ohoxekcjjjj94hokalao87ebdndnavaifar9R:YaqNJbbbZMgk:lJbbb9p9DTmbak:Ohixekcjjjj94hikabai87ebdndnaDadcetGadceGV:ZaqNJbbbZMgq:lJbbb9p9DTmbaq:Ohdxekcjjjj94hdkawad87ebabcwfhbaecufgembkkk9teiucbcbyd:K:G:cjbgeabcifc98GfgbBd:K:G:cjbdndnabZbcztgd9nmbcuhiabad9RcFFifcz4nbcuSmekaehikaik;LeeeudndnaeabVciGTmbabhixekdndnadcz9pmbabhixekabhiinaiaeydbBdbaiclfaeclfydbBdbaicwfaecwfydbBdbaicxfaecxfydbBdbaeczfheaiczfhiadc9Wfgdcs0mbkkadcl6mbinaiaeydbBdbaeclfheaiclfhiadc98fgdci0mbkkdnadTmbinaiaeRbb86bbaicefhiaecefheadcufgdmbkkabk;aeedudndnabciGTmbabhixekaecFeGc:b:c:ew2hldndnadcz9pmbabhixekabhiinaialBdbaicxfalBdbaicwfalBdbaiclfalBdbaiczfhiadc9Wfgdcs0mbkkadcl6mbinaialBdbaiclfhiadc98fgdci0mbkkdnadTmbinaiae86bbaicefhiadcufgdmbkkabkk83dbcj:Gdk8Kbbbbdbbblbbbwbbbbbbbebbbdbbblbbbwbbbbc:K:Gdkl8W:qbb`,t=`b9H79TebbbeKl9Gbb9Gvuuuuueu9Giuuub9Geueuixkbbebeeddddilve9Weeeviebeoweuecj:Gdkr;Neqo9TW9T9VV95dbH9F9F939H79T9F9J9H229F9Jt9VV7bb8A9TW79O9V9Wt9F9KW9J9V9KW9wWVtW949c919M9MWVbdY9TW79O9V9Wt9F9KW9J9V9KW69U9KW949c919M9MWVblE9TW79O9V9Wt9F9KW9J9V9KW69U9KW949tWG91W9U9JWbvL9TW79O9V9Wt9F9KW9J9V9KWS9P2tWV9p9JtboK9TW79O9V9Wt9F9KW9J9V9KWS9P2tWV9r919HtbrL9TW79O9V9Wt9F9KW9J9V9KWS9P2tWVT949WbwY9TW79O9V9Wt9F9KW9J9V9KWS9P2tWVJ9V29VVbDl79IV9Rbqq:W9Dklbzik94evu8Jjjjjbcz9Rhbcbheincbhdcbhiinabcwfadfaicjuaead4ceGglE86bbaialfhiadcefgdcw9hmbkaeai86b:q:W:cjbaecitab8Piw83i:q:G:cjbaecefgecjd9hmbkk:JBl8Aud97dur978Jjjjjbcj;kb9Rgv8Kjjjjbc9:hodnalTmbcuhoaiRbbgrc;WeGc:Ge9hmbarcsGgwce0mbc9:hoalcufadcd4cbawEgDadfgrcKcaawEgqaraq0Egk6mbaialfgxar9RhodnadTgmmbavaoad;8qbbkaicefhPcj;abad9Uc;WFbGcjdadca0EhsdndndnadTmbaoadfhzcbhHinaeaH9nmdaxaP9RaD6miabaHad2fhOaPaDfhAasaeaH9RaHasfae6EgCcsfgocl4cifcd4hXavcj;cbfaoc9WGgQcetfhLavcj;cbfaQci2fhKavcj;cbfaQfhYcbh8Aaoc;ab6hEincbh3dnawTmbaPa8Acd4fRbbh3kcbh5avcj;cbfh8Eindndndndna3a5cet4ciGgoc9:fPdebdkaxaA9RaQ6mwdnaQTmbavcj;cbfa5aQ2faAaQ;8qbbkaAaCfhAxdkaQTmeavcj;cbfa5aQ2fcbaQ;8kbxekaxaA9RaX6moaoclVcbawEhraAaXfhocbhidnaEmbaxao9Rc;Gb6mbcbhlina8EalfhidndndndndndnaAalco4fRbbgqciGarfPDbedibledibkaipxbbbbbbbbbbbbbbbbpklbxlkaiaopbblaopbbbg8Fclp:mea8FpmbzeHdOiAlCvXoQrLg8Fcdp:mea8FpmbzeHdOiAlCvXoQrLpxiiiiiiiiiiiiiiiip9ogapxiiiiiiiiiiiiiiiip8Jg8Fp5b9cjF;8;4;W;G;ab9:9cU1:Nghcitpbi:q:G:cjbahRb:q:W:cjbghpsa8Fp5e9cjF;8;4;W;G;ab9:9cU1:Nggcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPaaa8Fp9spklbahaoclffagRb:q:W:cjbfhoxikaiaopbbwaopbbbg8Fclp:mea8FpmbzeHdOiAlCvXoQrLpxssssssssssssssssp9ogapxssssssssssssssssp8Jg8Fp5b9cjF;8;4;W;G;ab9:9cU1:Nghcitpbi:q:G:cjbahRb:q:W:cjbghpsa8Fp5e9cjF;8;4;W;G;ab9:9cU1:Nggcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPaaa8Fp9spklbahaocwffagRb:q:W:cjbfhoxdkaiaopbbbpklbaoczfhoxekaiaopbbdaoRbbghcitpbi:q:G:cjbahRb:q:W:cjbghpsaoRbeggcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPpklbahaocdffagRb:q:W:cjbfhokdndndndndndnaqcd4ciGarfPDbedibledibkaiczfpxbbbbbbbbbbbbbbbbpklbxlkaiczfaopbblaopbbbg8Fclp:mea8FpmbzeHdOiAlCvXoQrLg8Fcdp:mea8FpmbzeHdOiAlCvXoQrLpxiiiiiiiiiiiiiiiip9ogapxiiiiiiiiiiiiiiiip8Jg8Fp5b9cjF;8;4;W;G;ab9:9cU1:Nghcitpbi:q:G:cjbahRb:q:W:cjbghpsa8Fp5e9cjF;8;4;W;G;ab9:9cU1:Nggcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPaaa8Fp9spklbahaoclffagRb:q:W:cjbfhoxikaiczfaopbbwaopbbbg8Fclp:mea8FpmbzeHdOiAlCvXoQrLpxssssssssssssssssp9ogapxssssssssssssssssp8Jg8Fp5b9cjF;8;4;W;G;ab9:9cU1:Nghcitpbi:q:G:cjbahRb:q:W:cjbghpsa8Fp5e9cjF;8;4;W;G;ab9:9cU1:Nggcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPaaa8Fp9spklbahaocwffagRb:q:W:cjbfhoxdkaiczfaopbbbpklbaoczfhoxekaiczfaopbbdaoRbbghcitpbi:q:G:cjbahRb:q:W:cjbghpsaoRbeggcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPpklbahaocdffagRb:q:W:cjbfhokdndndndndndnaqcl4ciGarfPDbedibledibkaicafpxbbbbbbbbbbbbbbbbpklbxlkaicafaopbblaopbbbg8Fclp:mea8FpmbzeHdOiAlCvXoQrLg8Fcdp:mea8FpmbzeHdOiAlCvXoQrLpxiiiiiiiiiiiiiiiip9ogapxiiiiiiiiiiiiiiiip8Jg8Fp5b9cjF;8;4;W;G;ab9:9cU1:Nghcitpbi:q:G:cjbahRb:q:W:cjbghpsa8Fp5e9cjF;8;4;W;G;ab9:9cU1:Nggcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPaaa8Fp9spklbahaoclffagRb:q:W:cjbfhoxikaicafaopbbwaopbbbg8Fclp:mea8FpmbzeHdOiAlCvXoQrLpxssssssssssssssssp9ogapxssssssssssssssssp8Jg8Fp5b9cjF;8;4;W;G;ab9:9cU1:Nghcitpbi:q:G:cjbahRb:q:W:cjbghpsa8Fp5e9cjF;8;4;W;G;ab9:9cU1:Nggcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPaaa8Fp9spklbahaocwffagRb:q:W:cjbfhoxdkaicafaopbbbpklbaoczfhoxekaicafaopbbdaoRbbghcitpbi:q:G:cjbahRb:q:W:cjbghpsaoRbeggcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPpklbahaocdffagRb:q:W:cjbfhokdndndndndndnaqco4arfPDbedibledibkaic8Wfpxbbbbbbbbbbbbbbbbpklbxlkaic8Wfaopbblaopbbbg8Fclp:mea8FpmbzeHdOiAlCvXoQrLg8Fcdp:mea8FpmbzeHdOiAlCvXoQrLpxiiiiiiiiiiiiiiiip9ogapxiiiiiiiiiiiiiiiip8Jg8Fp5b9cjF;8;4;W;G;ab9:9cU1:Ngicitpbi:q:G:cjbaiRb:q:W:cjbgipsa8Fp5e9cjF;8;4;W;G;ab9:9cU1:Ngqcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPaaa8Fp9spklbaiaoclffaqRb:q:W:cjbfhoxikaic8Wfaopbbwaopbbbg8Fclp:mea8FpmbzeHdOiAlCvXoQrLpxssssssssssssssssp9ogapxssssssssssssssssp8Jg8Fp5b9cjF;8;4;W;G;ab9:9cU1:Ngicitpbi:q:G:cjbaiRb:q:W:cjbgipsa8Fp5e9cjF;8;4;W;G;ab9:9cU1:Ngqcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPaaa8Fp9spklbaiaocwffaqRb:q:W:cjbfhoxdkaic8Wfaopbbbpklbaoczfhoxekaic8WfaopbbdaoRbbgicitpbi:q:G:cjbaiRb:q:W:cjbgipsaoRbegqcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPpklbaiaocdffaqRb:q:W:cjbfhokalc;abfhialcjefaQ0meaihlaxao9Rc;Fb0mbkkdnaiaQ9pmbaici4hlinaxao9RcK6mwa8EaifhqdndndndndndnaAaico4fRbbalcoG4ciGarfPDbedibledibkaqpxbbbbbbbbbbbbbbbbpkbbxlkaqaopbblaopbbbg8Fclp:mea8FpmbzeHdOiAlCvXoQrLg8Fcdp:mea8FpmbzeHdOiAlCvXoQrLpxiiiiiiiiiiiiiiiip9ogapxiiiiiiiiiiiiiiiip8Jg8Fp5b9cjF;8;4;W;G;ab9:9cU1:Nghcitpbi:q:G:cjbahRb:q:W:cjbghpsa8Fp5e9cjF;8;4;W;G;ab9:9cU1:Nggcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPaaa8Fp9spkbbahaoclffagRb:q:W:cjbfhoxikaqaopbbwaopbbbg8Fclp:mea8FpmbzeHdOiAlCvXoQrLpxssssssssssssssssp9ogapxssssssssssssssssp8Jg8Fp5b9cjF;8;4;W;G;ab9:9cU1:Nghcitpbi:q:G:cjbahRb:q:W:cjbghpsa8Fp5e9cjF;8;4;W;G;ab9:9cU1:Nggcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPaaa8Fp9spkbbahaocwffagRb:q:W:cjbfhoxdkaqaopbbbpkbbaoczfhoxekaqaopbbdaoRbbghcitpbi:q:G:cjbahRb:q:W:cjbghpsaoRbeggcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPpkbbahaocdffagRb:q:W:cjbfhokalcdfhlaiczfgiaQ6mbkkaohAaoTmoka8EaQfh8Ea5cefg5cl9hmbkdndndndnawTmbaza8Acd4fRbbglciGPlbedwbkaQTmdavcjdfa8Afhlava8Afpbdbh8Jcbhoinalavcj;cbfaofpblbg8KaYaofpblbg8LpmbzeHdOiAlCvXoQrLg8MaLaofpblbg8NaKaofpblbgypmbzeHdOiAlCvXoQrLg8PpmbezHdiOAlvCXorQLg8Fcep9Ta8Fpxeeeeeeeeeeeeeeeegap9op9Hp9rg8Fa8Jp9Ug8Jp9Abbbaladfgla8Ja8Fa8Fpmlvorlvorlvorlvorp9Ug8Jp9Abbbaladfgla8Ja8Fa8FpmwDqkwDqkwDqkwDqkp9Ug8Jp9Abbbaladfgla8Ja8Fa8FpmxmPsxmPsxmPsxmPsp9Ug8Jp9Abbbaladfgla8Ja8Ma8PpmwDKYqk8AExm35Ps8E8Fg8Fcep9Ta8Faap9op9Hp9rg8Fp9Ug8Jp9Abbbaladfgla8Ja8Fa8Fpmlvorlvorlvorlvorp9Ug8Jp9Abbbaladfgla8Ja8Fa8FpmwDqkwDqkwDqkwDqkp9Ug8Jp9Abbbaladfgla8Ja8Fa8FpmxmPsxmPsxmPsxmPsp9Ug8Jp9Abbbaladfgla8Ja8Ka8LpmwKDYq8AkEx3m5P8Es8Fg8Ka8NaypmwKDYq8AkEx3m5P8Es8Fg8LpmbezHdiOAlvCXorQLg8Fcep9Ta8Faap9op9Hp9rg8Fp9Ug8Jp9Abbbaladfgla8Ja8Fa8Fpmlvorlvorlvorlvorp9Ug8Jp9Abbbaladfgla8Ja8Fa8FpmwDqkwDqkwDqkwDqkp9Ug8Jp9Abbbaladfgla8Ja8Fa8FpmxmPsxmPsxmPsxmPsp9Ug8Jp9Abbbaladfgla8Ja8Ka8LpmwDKYqk8AExm35Ps8E8Fg8Fcep9Ta8Faap9op9Hp9rg8Fp9Ugap9Abbbaladfglaaa8Fa8Fpmlvorlvorlvorlvorp9Ugap9Abbbaladfglaaa8Fa8FpmwDqkwDqkwDqkwDqkp9Ugap9Abbbaladfglaaa8Fa8FpmxmPsxmPsxmPsxmPsp9Ug8Jp9AbbbaladfhlaoczfgoaQ6mbxikkaQTmeavcjdfa8Afhlava8Afpbdbh8Jcbhoinalavcj;cbfaofpblbg8KaYaofpblbg8LpmbzeHdOiAlCvXoQrLg8MaLaofpblbg8NaKaofpblbgypmbzeHdOiAlCvXoQrLg8PpmbezHdiOAlvCXorQLg8Fcep:nea8Fpxebebebebebebebebgap9op:bep9rg8Fa8Jp:oeg8Jp9Abbbaladfgla8Ja8Fa8Fpmlvorlvorlvorlvorp:oeg8Jp9Abbbaladfgla8Ja8Fa8FpmwDqkwDqkwDqkwDqkp:oeg8Jp9Abbbaladfgla8Ja8Fa8FpmxmPsxmPsxmPsxmPsp:oeg8Jp9Abbbaladfgla8Ja8Ma8PpmwDKYqk8AExm35Ps8E8Fg8Fcep:nea8Faap9op:bep9rg8Fp:oeg8Jp9Abbbaladfgla8Ja8Fa8Fpmlvorlvorlvorlvorp:oeg8Jp9Abbbaladfgla8Ja8Fa8FpmwDqkwDqkwDqkwDqkp:oeg8Jp9Abbbaladfgla8Ja8Fa8FpmxmPsxmPsxmPsxmPsp:oeg8Jp9Abbbaladfgla8Ja8Ka8LpmwKDYq8AkEx3m5P8Es8Fg8Ka8NaypmwKDYq8AkEx3m5P8Es8Fg8LpmbezHdiOAlvCXorQLg8Fcep:nea8Faap9op:bep9rg8Fp:oeg8Jp9Abbbaladfgla8Ja8Fa8Fpmlvorlvorlvorlvorp:oeg8Jp9Abbbaladfgla8Ja8Fa8FpmwDqkwDqkwDqkwDqkp:oeg8Jp9Abbbaladfgla8Ja8Fa8FpmxmPsxmPsxmPsxmPsp:oeg8Jp9Abbbaladfgla8Ja8Ka8LpmwDKYqk8AExm35Ps8E8Fg8Fcep:nea8Faap9op:bep9rg8Fp:oegap9Abbbaladfglaaa8Fa8Fpmlvorlvorlvorlvorp:oegap9Abbbaladfglaaa8Fa8FpmwDqkwDqkwDqkwDqkp:oegap9Abbbaladfglaaa8Fa8FpmxmPsxmPsxmPsxmPsp:oeg8Jp9AbbbaladfhlaoczfgoaQ6mbxdkkaQTmbcbhocbalcl4gl9Rc8FGhiavcjdfa8Afhrava8Afpbdbhainaravcj;cbfaofpblbg8JaYaofpblbg8KpmbzeHdOiAlCvXoQrLg8LaLaofpblbg8MaKaofpblbg8NpmbzeHdOiAlCvXoQrLgypmbezHdiOAlvCXorQLg8Faip:Rea8Falp:Tep9qg8Faap9rgap9Abbbaradfgraaa8Fa8Fpmlvorlvorlvorlvorp9rgap9Abbbaradfgraaa8Fa8FpmwDqkwDqkwDqkwDqkp9rgap9Abbbaradfgraaa8Fa8FpmxmPsxmPsxmPsxmPsp9rgap9Abbbaradfgraaa8LaypmwDKYqk8AExm35Ps8E8Fg8Faip:Rea8Falp:Tep9qg8Fp9rgap9Abbbaradfgraaa8Fa8Fpmlvorlvorlvorlvorp9rgap9Abbbaradfgraaa8Fa8FpmwDqkwDqkwDqkwDqkp9rgap9Abbbaradfgraaa8Fa8FpmxmPsxmPsxmPsxmPsp9rgap9Abbbaradfgraaa8Ja8KpmwKDYq8AkEx3m5P8Es8Fg8Ja8Ma8NpmwKDYq8AkEx3m5P8Es8Fg8KpmbezHdiOAlvCXorQLg8Faip:Rea8Falp:Tep9qg8Fp9rgap9Abbbaradfgraaa8Fa8Fpmlvorlvorlvorlvorp9rgap9Abbbaradfgraaa8Fa8FpmwDqkwDqkwDqkwDqkp9rgap9Abbbaradfgraaa8Fa8FpmxmPsxmPsxmPsxmPsp9rgap9Abbbaradfgraaa8Ja8KpmwDKYqk8AExm35Ps8E8Fg8Faip:Rea8Falp:Tep9qg8Fp9rgap9Abbbaradfgraaa8Fa8Fpmlvorlvorlvorlvorp9rgap9Abbbaradfgraaa8Fa8FpmwDqkwDqkwDqkwDqkp9rgap9Abbbaradfgraaa8Fa8FpmxmPsxmPsxmPsxmPsp9rgap9AbbbaradfhraoczfgoaQ6mbkka8Aclfg8Aad6mbkdnaCad2goTmbaOavcjdfao;8qbbkdnammbavavcjdfaCcufad2fad;8qbbkaCaHfhHc9:hoaAhPaAmbxlkkaeTmbaDalfhrcbhocuhlinaralaD9RglfaD6mdasaeao9Raoasfae6Eaofgoae6mbkaial9RhPkcbc99axaP9RakSEhoxekc9:hokavcj;kbf8Kjjjjbaokwbz:bjjjbkNsezu8Jjjjjbc;ae9Rgv8Kjjjjbc9:hodnalaeci9UgrcHf6mbcuhoaiRbbgwc;WeGc;Ge9hmbawcsGgDce0mbavc;abfcFecje;8kbav9cu83iUav9cu83i8Wav9cu83iyav9cu83iaav9cu83iKav9cu83izav9cu83iwav9cu83ibaialfc9WfhqaicefgwarfhldnaeTmbcmcsaDceSEhkcbhxcbhmcbhrcbhicbhoindnalaq9nmbc9:hoxikdndnawRbbgDc;Ve0mbavc;abfaoaDcu7gPcl4fcsGcitfgsydlhzasydbhHdndnaDcsGgsak9pmbavaiaPfcsGcdtfydbaxasEhDaxasTgOfhxxekdndnascsSmbcehOasc987asamffcefhDxekalcefhDal8SbbgscFeGhPdndnascu9mmbaDhlxekalcvfhlaPcFbGhPcrhsdninaD8SbbgOcFbGastaPVhPaOcu9kmeaDcefhDascrfgsc8J9hmbxdkkaDcefhlkcehOaPce4cbaPceG9R7amfhDkaDhmkavc;abfaocitfgsaDBdbasazBdlavaicdtfaDBdbavc;abfaocefcsGcitfgsaHBdbasaDBdlaocdfhoaOaifhidnadcd9hmbabarcetfgsaH87ebasclfaD87ebascdfaz87ebxdkabarcdtfgsaHBdbascwfaDBdbasclfazBdbxekdnaDcpe0mbavaiaqaDcsGfRbbgscl4gP9RcsGcdtfydbaxcefgOaPEhDavaias9RcsGcdtfydbaOaPTgzfgOascsGgPEhsaPThPdndnadcd9hmbabarcetfgHax87ebaHclfas87ebaHcdfaD87ebxekabarcdtfgHaxBdbaHcwfasBdbaHclfaDBdbkavaicdtfaxBdbavc;abfaocitfgHaDBdbaHaxBdlavaicefgicsGcdtfaDBdbavc;abfaocefcsGcitfgHasBdbaHaDBdlavaiazfgicsGcdtfasBdbavc;abfaocdfcsGcitfgDaxBdbaDasBdlaocifhoaiaPfhiaOaPfhxxekaxcbalRbbgsEgHaDc;:eSgDfhOascsGhAdndnascl4gCmbaOcefhzxekaOhzavaiaC9RcsGcdtfydbhOkdndnaAmbazcefhxxekazhxavaias9RcsGcdtfydbhzkdndnaDTmbalcefhDxekalcdfhDal8SbegPcFeGhsdnaPcu9kmbalcofhHascFbGhscrhldninaD8SbbgPcFbGaltasVhsaPcu9kmeaDcefhDalcrfglc8J9hmbkaHhDxekaDcefhDkasce4cbasceG9R7amfgmhHkdndnaCcsSmbaDhsxekaDcefhsaD8SbbglcFeGhPdnalcu9kmbaDcvfhOaPcFbGhPcrhldninas8SbbgDcFbGaltaPVhPaDcu9kmeascefhsalcrfglc8J9hmbkaOhsxekascefhskaPce4cbaPceG9R7amfgmhOkdndnaAcsSmbashlxekascefhlas8SbbgDcFeGhPdnaDcu9kmbascvfhzaPcFbGhPcrhDdninal8SbbgscFbGaDtaPVhPascu9kmealcefhlaDcrfgDc8J9hmbkazhlxekalcefhlkaPce4cbaPceG9R7amfgmhzkdndnadcd9hmbabarcetfgDaH87ebaDclfaz87ebaDcdfaO87ebxekabarcdtfgDaHBdbaDcwfazBdbaDclfaOBdbkavc;abfaocitfgDaOBdbaDaHBdlavaicdtfaHBdbavc;abfaocefcsGcitfgDazBdbaDaOBdlavaicefgicsGcdtfaOBdbavc;abfaocdfcsGcitfgDaHBdbaDazBdlavaiaCTaCcsSVfgicsGcdtfazBdbaiaATaAcsSVfhiaocifhokawcefhwaocsGhoaicsGhiarcifgrae6mbkkcbc99alaqSEhokavc;aef8Kjjjjbaok:clevu8Jjjjjbcz9Rhvdnalaecvf9pmbc9:skdnaiRbbc;:eGc;qeSmbcuskav9cb83iwaicefhoaialfc98fhrdnaeTmbdnadcdSmbcbhwindnaoar6mbc9:skaocefhlao8SbbgicFeGhddndnaicu9mmbalhoxekaocvfhoadcFbGhdcrhidninal8SbbgDcFbGaitadVhdaDcu9kmealcefhlaicrfgic8J9hmbxdkkalcefhokabawcdtfadc8Etc8F91adcd47avcwfadceGcdtVglydbfgiBdbalaiBdbawcefgwae9hmbxdkkcbhwindnaoar6mbc9:skaocefhlao8SbbgicFeGhddndnaicu9mmbalhoxekaocvfhoadcFbGhdcrhidninal8SbbgDcFbGaitadVhdaDcu9kmealcefhlaicrfgic8J9hmbxdkkalcefhokabawcetfadc8Etc8F91adcd47avcwfadceGcdtVglydbfgi87ebalaiBdbawcefgwae9hmbkkcbc99aoarSEk;Toio97eue97aec98Ghedndnadcl9hmbaeTmecbhdinababpbbbgicKp:RecKp:Sep;6eglaicwp:RecKp:Sep;6ealp;Geaiczp:RecKp:Sep;6egvp;Gep;Kep;Legopxbbbbbbbbbbbbbbbbp:2egralpxbbbjbbbjbbbjbbbjgwp9op9rp;Keglpxbb;:9cbb;:9cbb;:9cbb;:9calalp;Meaoaop;Meavaravawp9op9rp;Keglalp;Mep;Kep;Kep;Jep;Negvp;Mepxbbn0bbn0bbn0bbn0grp;KepxFbbbFbbbFbbbFbbbp9oaipxbbbFbbbFbbbFbbbFp9op9qalavp;Mearp;Kecwp:RepxbFbbbFbbbFbbbFbbp9op9qaoavp;Mearp;Keczp:RepxbbFbbbFbbbFbbbFbp9op9qpkbbabczfhbadclfgdae6mbxdkkaeTmbcbhdinabczfgDaDpbbbgipxbbbbbbFFbbbbbbFFgwp9oabpbbbgoaipmbediwDqkzHOAKY8AEgvczp:Reczp:Sep;6eglaoaipmlvorxmPsCXQL358E8FpxFubbFubbFubbFubbp9op;6eavczp:Sep;6egvp;Gealp;Gep;Kep;Legipxbbbbbbbbbbbbbbbbp:2egralpxbbbjbbbjbbbjbbbjgqp9op9rp;Keglpxb;:FSb;:FSb;:FSb;:FSalalp;Meaiaip;Meavaravaqp9op9rp;Keglalp;Mep;Kep;Kep;Jep;Negvp;Mepxbbn0bbn0bbn0bbn0grp;KepxFFbbFFbbFFbbFFbbp9oaiavp;Mearp;Keczp:Rep9qgialavp;Mearp;KepxFFbbFFbbFFbbFFbbp9oglpmwDKYqk8AExm35Ps8E8Fp9qpkbbabaoawp9oaialpmbezHdiOAlvCXorQLp9qpkbbabcafhbadclfgdae6mbkkk;2ileue97euo97dnaec98GgiTmbcbheinabcKfpx:ji:1S:ji:1S:ji:1S:ji:1SabpbbbglabczfgvpbbbgopmlvorxmPsCXQL358E8Fgrczp:Segwpxibbbibbbibbbibbbp9qp;6egDp;NegqaDaDp;MegDaDp;KealaopmbediwDqkzHOAKY8AEgDczp:Reczp:Sep;6eglalp;MeaDczp:Sep;6egoaop;Mearczp:Reczp:Sep;6egrarp;Mep;Kep;Kep;Lepxbbbbbbbbbbbbbbbbp:4ep;Jep;Mepxbbn0bbn0bbn0bbn0gDp;KepxFFbbFFbbFFbbFFbbgkp9oaqaop;MeaDp;Keczp:Rep9qgoaqalp;MeaDp;Keakp9oaqarp;MeaDp;Keczp:Rep9qgDpmwDKYqk8AExm35Ps8E8Fglp5eawclp:RegqpEi:T:j83ibavalp5baqpEd:T:j83ibabcwfaoaDpmbezHdiOAlvCXorQLgDp5eaqpEe:T:j83ibabaDp5baqpEb:T:j83ibabcafhbaeclfgeai6mbkkkuee97dnadcd4ae2c98GgeTmbcbhdinababpbbbgicwp:Recwp:Sep;6eaicep:SepxbbjFbbjFbbjFbbjFp9opxbbjZbbjZbbjZbbjZp:Uep;Mepkbbabczfhbadclfgdae6mbkkk:Sodw97euaec98Ghedndnadcl9hmbaeTmecbhdinabpxbbuJbbuJbbuJbbuJabpbbbgicKp:TeglaicYp:Tep9qgvcdp:Teavp9qgvclp:Teavp9qgop;6ep;Negvaicwp:RecKp:SegraipxFbbbFbbbFbbbFbbbgwp9ogDp:Uep;6ep;Mepxbbn0bbn0bbn0bbn0gqp;Kecwp:RepxbFbbbFbbbFbbbFbbp9oavaDarp:Xeaiczp:RecKp:Segip:Uep;6ep;Meaqp;Keawp9op9qavaDaraip:Uep:Xep;6ep;Meaqp;Keczp:RepxbbFbbbFbbbFbbbFbp9op9qavaoalcep:Rep9oalpxebbbebbbebbbebbbp9op9qp;6ep;Meaqp;KecKp:Rep9qpkbbabczfhbadclfgdae6mbxdkkaeTmbcbhdinabczfgkpxbFu9hbFu9hbFu9hbFu9habpbbbglakpbbbgrpmlvorxmPsCXQL358E8Fgvczp:TegqavcHp:Tep9qgicdp:Teaip9qgiclp:Teaip9qgicwp:Teaip9qgop;6ep;NegialarpmbediwDqkzHOAKY8AEgDpxFFbbFFbbFFbbFFbbglp9ograDczp:Segwp:Ueavczp:Reczp:SegDp:Xep;6ep;Mepxbbn0bbn0bbn0bbn0gvp;Kealp9oaiarawaDp:Uep:Xep;6ep;Meavp;Keczp:Rep9qgwaiaoaqcep:Rep9oaqpxebbbebbbebbbebbbp9op9qp;6ep;Meavp;Keczp:ReaiaDarp:Uep;6ep;Meavp;Kealp9op9qgipmwDKYqk8AExm35Ps8E8FpkbbabawaipmbezHdiOAlvCXorQLpkbbabcafhbadclfgdae6mbkkk9teiucbcbydj:G:cjbgeabcifc98GfgbBdj:G:cjbdndnabZbcztgd9nmbcuhiabad9RcFFifcz4nbcuSmekaehikaikkxebcj:Gdklz:zbb`,n=new Uint8Array([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,3,2,0,0,5,3,1,0,1,12,1,0,10,22,2,12,0,65,0,65,0,65,0,252,10,0,0,11,7,0,65,0,253,15,26,11]),r=new Uint8Array([32,0,65,2,1,106,34,33,3,128,11,4,13,64,6,253,10,7,15,116,127,5,8,12,40,16,19,54,20,9,27,255,113,17,42,67,24,23,146,148,18,14,22,45,70,69,56,114,101,21,25,63,75,136,108,28,118,29,73,115]);if(typeof WebAssembly!=`object`)return{supported:!1};var i=WebAssembly.validate(n)?s(t):s(e),a,o=WebAssembly.instantiate(i,{}).then(function(e){a=e.instance,a.exports.__wasm_call_ctors()});function s(e){for(var t=new Uint8Array(e.length),n=0;n<e.length;++n){var i=e.charCodeAt(n);t[n]=i>96?i-97:i>64?i-39:i+4}for(var a=0,n=0;n<e.length;++n)t[a++]=t[n]<60?r[t[n]]:(t[n]-60)*64+t[++n];return t.buffer.slice(0,a)}function c(e,t,n,r,i,a,o){var s=e.exports.sbrk,c=r+3&-4,l=s(c*i),u=s(a.length),d=new Uint8Array(e.exports.memory.buffer);d.set(a,u);var f=t(l,r,i,u,a.length);if(f==0&&o&&o(l,c,i),n.set(d.subarray(l,l+r*i)),s(l-s(0)),f!=0)throw Error(`Malformed buffer data: `+f)}var l={NONE:``,OCTAHEDRAL:`meshopt_decodeFilterOct`,QUATERNION:`meshopt_decodeFilterQuat`,EXPONENTIAL:`meshopt_decodeFilterExp`,COLOR:`meshopt_decodeFilterColor`},u={ATTRIBUTES:`meshopt_decodeVertexBuffer`,TRIANGLES:`meshopt_decodeIndexBuffer`,INDICES:`meshopt_decodeIndexSequence`},d=[],f=0;function p(e){var t={object:new Worker(e),pending:0,requests:{}};return t.object.onmessage=function(e){var n=e.data;t.pending-=n.count,t.requests[n.id][n.action](n.value),delete t.requests[n.id]},t}function m(e){for(var t=`self.ready = WebAssembly.instantiate(new Uint8Array([`+new Uint8Array(i)+`]), {}).then(function(result) { result.instance.exports.__wasm_call_ctors(); return result.instance; });self.onmessage = `+g.name+`;`+c.toString()+g.toString(),n=new Blob([t],{type:`text/javascript`}),r=URL.createObjectURL(n),a=d.length;a<e;++a)d[a]=p(r);for(var a=e;a<d.length;++a)d[a].object.postMessage({});d.length=e,URL.revokeObjectURL(r)}function h(e,t,n,r,i){for(var a=d[0],o=1;o<d.length;++o)d[o].pending<a.pending&&(a=d[o]);return new Promise(function(o,s){var c=new Uint8Array(n),l=++f;a.pending+=e,a.requests[l]={resolve:o,reject:s},a.object.postMessage({id:l,count:e,size:t,source:c,mode:r,filter:i},[c.buffer])})}function g(e){var t=e.data;self.ready.then(function(e){if(!t.id)return self.close();try{var n=new Uint8Array(t.count*t.size);c(e,e.exports[t.mode],n,t.count,t.size,t.source,e.exports[t.filter]),self.postMessage({id:t.id,count:t.count,action:`resolve`,value:n},[n.buffer])}catch(e){self.postMessage({id:t.id,count:t.count,action:`reject`,value:e})}})}return{ready:o,supported:!0,useWorkers:function(e){m(e)},decodeVertexBuffer:function(e,t,n,r,i){c(a,a.exports.meshopt_decodeVertexBuffer,e,t,n,r,a.exports[l[i]])},decodeIndexBuffer:function(e,t,n,r){c(a,a.exports.meshopt_decodeIndexBuffer,e,t,n,r)},decodeIndexSequence:function(e,t,n,r){c(a,a.exports.meshopt_decodeIndexSequence,e,t,n,r)},decodeGltfBuffer:function(e,t,n,r,i,o){c(a,a.exports[u[i]],e,t,n,r,a.exports[l[o]])},decodeGltfBufferAsync:function(e,t,n,r,i){return d.length>0?h(e,t,n,u[r],l[i]):o.then(function(){var o=new Uint8Array(e*t);return c(a,a.exports[u[r]],o,e,t,n,a.exports[l[i]]),o})}}})(),Ur=1024,Wr=(e,t,n)=>t>0&&e>0?e+(t*Math.log1p(e/t)-e)*n:e,Gr=`
uniform float uSquash;
uniform float uExplode;
float axonSquash(float y) { return uSquash > 0.0 && y > 0.0 ? mix(y, uSquash * log(1.0 + y / uSquash), uExplode) : y; }
`,Kr=`
vec4 mvPosition = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition.y = axonSquash(mvPosition.y);
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;
`,qr=`
#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
  vec4 worldPosition = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    worldPosition = instanceMatrix * worldPosition;
  #endif
  worldPosition.y = axonSquash(worldPosition.y);
  worldPosition = modelMatrix * worldPosition;
#endif
`,Jr=e=>e.replace(`#include <project_vertex>`,Kr).replace(`#include <worldpos_vertex>`,qr);function Yr(e,t,n){Object.assign(e.uniforms,t);let r=(n===`draw`||n===`real`)&&Qr(t);r&&(e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>\nvarying float vGhost;\n${Xr}`).replace(`#include <clipping_planes_fragment>`,`#include <clipping_planes_fragment>\n${Zr}`)),e.vertexShader=Jr(e.vertexShader.replace(`#include <common>`,`#include <common>
${Gr}
attribute float featureId;
uniform sampler2D uFeatA;
uniform sampler2D uFeatB;
uniform float uFeatMix;
uniform float uGrow;
uniform float uHover;
uniform float uPin;
${n===`draw`||n===`real`?`varying vec3 vFeat;
varying float vHi;`:n===`pick`?`varying float vFid;`:``}
${r?`varying float vGhost;`:``}`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
{
  int fid = int(featureId + 0.5);
  ivec2 ft = ivec2(fid % ${Ur}, fid / ${Ur});
  vec4 fa = texelFetch(uFeatA, ft, 0);
  vec4 fb = texelFetch(uFeatB, ft, 0);
  float fd = fb.a * 0.7; // the building's moment in the rise, 0..0.7
  transformed.y *= max(smoothstep(fd, fd + 0.3, uGrow), 0.002);
  // the state (packStateTexel): ghost byte * 256 + gone byte, exact in a float
  float fsGhost = floor((fa.a + 0.5) / 256.0);
  float fsGone = (fa.a - fsGhost * 256.0) / 255.0;
  // taken down (edit/): it sinks into its footprint, then collapses to a point (no pixels, no shadow, no pick)
  transformed.y *= 1.0 - fsGone;
  if (fsGone > 0.999) transformed = vec3(0.0);
${r?`  vGhost = fsGhost / 255.0;`:``}
${n===`draw`||n===`real`?`  vFeat = mix(fa.rgb, fb.rgb, uFeatMix);
  vHi = abs(featureId - uPin) < 0.5 ? 2.0 : (abs(featureId - uHover) < 0.5 ? 1.0 : 0.0);`:n===`pick`?`  vFid = featureId + 1.0;`:``}
}`)),n!==`depth`&&n!==`real`&&(e.fragmentShader=n===`pick`?e.fragmentShader.replace(`#include <common>`,`#include <common>
varying float vFid;`).replace(`#include <dithering_fragment>`,`#include <dithering_fragment>
${ai}`):e.fragmentShader.replace(`#include <common>`,`#include <common>
uniform vec3 uHi;
varying vec3 vFeat;
varying float vHi;`).replace(`#include <color_fragment>`,`#include <color_fragment>
diffuseColor.rgb = mix(vFeat, uHi, vHi > 1.5 ? 0.62 : (vHi > 0.5 ? 0.3 : 0.0));`))}var Xr=`
float axonBayer2(vec2 p) { return mod(2.0 * p.x + 3.0 * p.y, 4.0); }
float axonBayer4(vec2 p) { return (4.0 * axonBayer2(mod(p, 2.0)) + axonBayer2(mod(floor(p / 2.0), 2.0)) + 0.5) / 16.0; }
`,Zr=`if (vGhost > 0.0 && axonBayer4(floor(gl_FragCoord.xy)) < vGhost * 0.75) discard;`,Qr=e=>e.uFeatState.value.userData.ghost===!0,$r=e=>Qr(e)?`-ghost`:``;function ei(e,t){let n=e.uFeatState.value.userData;(n.mats??=new Set).add(t)}function ti(e,t,n){Object.assign(e.uniforms,t),e.vertexShader=Jr(e.vertexShader.replace(`#include <common>`,`#include <common>\n${Gr}\nuniform float uGrow;\n${n?`attribute float featureId;`:``}`).replace(`#include <begin_vertex>`,n?`#include <begin_vertex>
{
  // merged features (trees with a _FEATURE_ID): each one rises from the ground at its own moment
  float id = fract(sin(featureId * 12.9898 + 4.1) * 43758.5453) * 0.7;
  transformed.y *= max(smoothstep(id, id + 0.3, uGrow), 0.002);
}`:`#include <begin_vertex>
{
#ifdef USE_INSTANCING
  float id = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453) * 0.7;
#else
  float id = 0.0;
#endif
  transformed *= max(smoothstep(id, id + 0.3, uGrow), 0.002);
}`))}function ni(e,t){let n=new f({color:`#ffffff`,roughness:.86,metalness:0});n.clippingPlanes=t,n.clipShadows=!0,n.onBeforeCompile=t=>Yr(t,e,`draw`),n.customProgramCacheKey=()=>`axon-feature`+$r(e),ei(e,n);let r=new ct;return r.onBeforeCompile=t=>Yr(t,e,`depth`),r.customProgramCacheKey=()=>`axon-feature-depth`,{mat:n,depth:r}}function ri(e,t){let n=new c({color:`#8b5cf6`,side:1,polygonOffset:!0,polygonOffsetFactor:2,polygonOffsetUnits:2});return n.clippingPlanes=t,n.onBeforeCompile=t=>Yr(t,e,`depth`),n.customProgramCacheKey=()=>`axon-feature-cap`,n}var ii=1<<20,ai=`gl_FragColor = vec4(mod(vFid, 256.0), mod(floor(vFid / 256.0), 256.0), floor(vFid / 65536.0), 255.0) / 255.0;`;function oi(e,t){let n=new c({toneMapped:!1,side:2});return n.clippingPlanes=t,n.onBeforeCompile=t=>{ti(t,e,!0),t.vertexShader=t.vertexShader.replace(`#include <common>`,`#include <common>
varying float vFid;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>\nvFid = featureId + 1.0 + ${ii}.0;`),t.fragmentShader=t.fragmentShader.replace(`#include <common>`,`#include <common>
varying float vFid;`).replace(`#include <dithering_fragment>`,`#include <dithering_fragment>\n${ai}`)},n.customProgramCacheKey=()=>`axon-standing-pick`,n}function si(e,t){let n=new c({toneMapped:!1});return n.clippingPlanes=t,n.onBeforeCompile=t=>Yr(t,e,`pick`),n.customProgramCacheKey=()=>`axon-feature-pick`,n}function ci(e,t){e.onBeforeCompile=e=>{Object.assign(e.uniforms,t),e.vertexShader=Jr(e.vertexShader.replace(`#include <common>`,`#include <common>\n${Gr}`))},e.customProgramCacheKey=()=>`axon-squash`}function li(e,t,n,r=!1){let i=e.clone();i.clippingPlanes=n,i.clipShadows=!0,i.onBeforeCompile=e=>ti(e,t,r),i.customProgramCacheKey=()=>r?`axon-standing`:`axon-instance`;let a=new ct;return a.onBeforeCompile=e=>ti(e,t,r),a.customProgramCacheKey=()=>r?`axon-standing-depth`:`axon-instance-depth`,{mat:i,depth:a}}function ui(e){let t=Math.max(1,Math.ceil(e/Ur)),n=new T(new Uint8Array(Ur*t*4),Ur,t,se,ze);return n.minFilter=n.magFilter=M,n.generateMipmaps=!1,n}function di(e,t){let n=e.uFeatState.value.image.data,r=e.uFeatA.value.image.data,i=Math.min(n.length,r.length)>>2;for(let e=t??0,a=t===void 0?i:Math.min(i,t+1);e<a;e++)r[e*4+3]=n[e*4+1]*256+n[e*4];e.uFeatA.value.needsUpdate=!0}function fi(e){let t=Math.max(1,Math.ceil(e/Ur)),n=new T(new Float32Array(Ur*t*4),Ur,t,se,h);return n.minFilter=n.magFilter=M,n.generateMipmaps=!1,n.needsUpdate=!0,n}function pi(e,t){let n=Array.from({length:t},()=>[]),r=new Float32Array(t*6);for(let e=0;e<t;e++)r.set([1/0,1/0,1/0,-1/0,-1/0,-1/0],e*6);return e.forEach((e,i)=>{let a=e.userData.axonDrawGeometry??e.geometry,o=a.attributes.position.array,s=a.attributes.featureId.array,c=a.index?.array,l=c?c.length:o.length/3,u=-1,d=0,f=e=>{u>=0&&u<t&&n[u].push([i,d,e-d])};for(let e=0;e<l;e+=3){let n=c?c[e]:e,i=Math.round(s[n]);if(i!==u&&(f(e),u=i,d=e),i<0||i>=t)continue;let a=i*6;for(let t=0;t<3;t++){let n=(c?c[e+t]:e+t)*3,i=o[n],s=o[n+1],l=o[n+2];i<r[a]&&(r[a]=i),s<r[a+1]&&(r[a+1]=s),l<r[a+2]&&(r[a+2]=l),i>r[a+3]&&(r[a+3]=i),s>r[a+4]&&(r[a+4]=s),l>r[a+5]&&(r[a+5]=l)}}f(l)}),{runs:n,boxes:r}}var mi=new Map,hi=new Map;function gi(e,t){let n=hi.get(e.base)??new Set;hi.set(e.base,n),t&&n.add(t);let r=mi.get(e.base);return r||(r=xi(e,e=>n.forEach(t=>t(e))),r.catch(()=>mi.delete(e.base)),mi.set(e.base,r)),t&&r.then(()=>n.delete(t),()=>n.delete(t)),r}function _i(e,t){let n=Promise.all(e.map(e=>fetch(e))).then(t=>(t.forEach((t,n)=>{if(!t.ok||!t.body)throw Error(`${e[n]}: ${t.status}`)}),t)),r=e.map(()=>0),i=e.map(()=>0),a=e.map(()=>!1),o=!1,s=0,c=()=>t(o?i.reduce((e,t)=>e+t,0)/s:a.reduce((e,t,n)=>e+(t?1:r[n]?Math.min(1,i[n]/r[n]):0),0)/e.length);return n.then(e=>{e.forEach((e,t)=>r[t]=+(e.headers.get(`content-length`)??0)),o=r.every(e=>e>0),s=r.reduce((e,t)=>e+t,0)},()=>{}),e.map(async(e,t)=>{let r=(await n)[t].body.getReader(),o=[];for(;;){let{done:e,value:n}=await r.read();if(e)break;o.push(n),i[t]+=n.length,c()}a[t]=!0,c();let s=new Uint8Array(i[t]),l=0;for(let e of o)s.set(e,l),l+=e.length;return s.buffer})}function vi(e){if(e instanceof j&&e.array instanceof Float32Array&&!e.normalized)return e;let t=e.itemSize,n=new Float32Array(e.count*t),r=[e.getX,e.getY,e.getZ,e.getW];for(let i=0;i<e.count;i++)for(let a=0;a<t;a++)n[i*t+a]=r[a].call(e,i);return new j(n,t)}function yi(e){let t=new Float32Array(e.count),n=e instanceof j&&e.normalized?e.array:null;for(let r=0;r<e.count;r++)t[r]=n?n[r]:e.getX(r);return new j(t,1)}var bi=new Set([`landcover`,`parcels`,`transit`]);async function xi(e,t){let{info:n}=e,r=new Un().setMeshoptDecoder(Hr),i=n.layers.some(e=>e.id===`buildings`),a=t=>fetch(e.base+t).then(e=>e.ok?e.json():[]).then(e=>Array.isArray(e)?e:[]).catch(()=>[]),o=n.layers.map((e,t)=>t),s=o.filter(e=>bi.has(n.layers[e].id));s.length===o.length&&(s=[]);let l=o.filter(e=>!s.includes(e)),u=l.some(e=>n.layers[e].id===`trees`),f=_i(l.map(t=>St(e,n.layers[t].file)),t);f.forEach(e=>e.catch(()=>{}));let[p,m,h]=await Promise.all([i?a(`buildings.json`):Promise.resolve([]),u?a(`trees.json`):Promise.resolve([]),Promise.all(s.map(t=>Ei(St(e,n.layers[t].file))))]),g=0,_=Math.max(1,p.length),v={uSquash:{value:0},uExplode:{value:0}},y={...v,uGrow:{value:0},uFeatA:{value:fi(_)},uFeatB:{value:fi(_)},uFeatMix:{value:1},uFeatState:{value:ui(_)},uHover:{value:-1},uPin:{value:-1},uHi:{value:new k(`#7c3aed`)}},S={...v,uGrow:{value:0}},C=new b(new H(0,1,0),-1e6),w=new c({color:`#8b5cf6`,transparent:!0,opacity:.07,depthWrite:!1,clippingPlanes:[C]}),T=n.layers.map(e=>{let t=new x;return t.name=e.id,{info:e,kind:`flat`,group:t,meshes:[],fades:[],yMin:0,yMax:0,off:0,clip:null,sheet:!1,squashed:!1,ready:!1}}),E=[],D=[],O=[],A=[],j=m,M=null,N=async(t,n)=>{let a=T[t],o=a.info,s=Ti(n),c=await r.parseAsync(s?.glb??n,e.base);c.scene.updateMatrixWorld(!0);let l=[];c.scene.traverse(e=>{let t=e;(t.isMesh||t.isLine||t.isPoints)&&l.push(t)});let u=new x,f=new Set;for(let e of l){let t=e.matrixWorld.clone();if(e.removeFromParent(),e.isInstancedMesh){let n=e,r=new U;for(let e=0;e<n.count;e++)n.getMatrixAt(e,r),n.setMatrixAt(e,r.premultiply(t));n.instanceMatrix.needsUpdate=!0,n.position.set(0,0,0),n.quaternion.identity(),n.scale.set(1,1,1),n.computeBoundingSphere(),n.computeBoundingBox()}else{let n=e.geometry;f.has(n)&&(n=n.clone());for(let e of[`position`,`normal`,`uv`])n.attributes[e]&&n.setAttribute(e,vi(n.attributes[e]));n.applyMatrix4(t),f.add(n),e.geometry=n,e.position.set(0,0,0),e.quaternion.identity(),e.scale.set(1,1,1)}e.updateMatrix();let n=Object.keys(e.geometry.attributes).find(e=>e.startsWith(`_feature_id`));n&&e.geometry.setAttribute(`featureId`,yi(e.geometry.attributes[n])),u.add(e)}let p=[...u.children],m=p.some(e=>e.isMesh&&e.geometry.attributes.featureId),h=o.id===`buildings`||!i&&!T.some(e=>e.ready&&e.kind===`feature`),g=m&&h?`feature`:p.some(e=>e.isInstancedMesh)?`instance`:m?`standing`:`flat`,_=new d().setFromObject(u),C=g===`flat`?null:new b(new H(0,-1,0),1e6),k=[],N=g!==`flat`,P=[];for(let e of p){let t=Array.isArray(e.material)?e.material:[e.material];if(g===`feature`&&e.geometry.attributes.featureId&&e.isMesh){let{mat:t,depth:n}=ni(y,[C]);e.geometry.attributes.normal||(t.flatShading=!0),e.material=t,e.customDepthMaterial=n,e.castShadow=e.receiveShadow=!0,e.layers.enable(7),E.push(e);let r=new R(e.geometry,w);r.visible=!1,D.push(r);let i=new R(e.geometry,ri(y,[C]));i.visible=!1,O.push(i),P.push(r,i)}else if(g===`instance`&&e.isInstancedMesh||g===`standing`&&e.isMesh&&e.geometry.attributes.featureId){let n=t.map(e=>li(e,S,[C],g===`standing`));for(let{mat:e}of n)e.metalness=0,e.roughness=Math.max(.8,e.roughness??1);e.material=n.length>1?n.map(e=>e.mat):n[0].mat,e.customDepthMaterial=n[0].depth,e.castShadow=e.receiveShadow=!0,g===`standing`&&o.id===`trees`&&j.length&&(M??=oi(S,[C]),e.layers.enable(7),A.push(e))}else{let n=t.map(e=>{let t=e.clone();t.userData.transparent=e.transparent;let n=s?.maps.get(c.parser.associations.get(e)?.materials??-1);return n&&(t.userData.map=!0,n.then(e=>{e&&(t.map=e,t.needsUpdate=!0,hn())})),`metalness`in t&&(t.metalness=0),`roughness`in t&&(t.roughness=Math.max(.75,t.roughness??1)),C&&(t.clippingPlanes=[C],t.clipShadows=!0),N&&ci(t,v),k.push(t),t});e.material=n.length>1?n:n[0],e.receiveShadow=!!e.isMesh,e.castShadow=!!e.isMesh&&o.id!==`ground`&&o.id!==`landcover`&&o.id!==`parcels`}}for(let e of P)u.add(e);let F=e=>!!e.map||e.userData.map===!0,ee=g===`flat`&&k.some(F),te=T.slice(0,t).filter(e=>e.ready),I=g===`flat`&&(o.id===`landcover`||ee&&te.some(e=>e.kind===`flat`&&e.fades.some(F)));Object.assign(a,{kind:g,meshes:p,fades:k,clip:C,sheet:I,squashed:g!==`flat`,ready:!0}),_.isEmpty()||(a.yMin=_.min.y,a.yMax=_.max.y),a.group.add(...u.children)};await Promise.all(l.map(async(e,t)=>{let n=await f[t];g+=n.byteLength,await N(e,n)})),h.forEach((e,t)=>{e&&(T[s[t]].yMin=e[0],T[s[t]].yMax=e[1])});let P=Math.max(40,n.explode?.gap_m??.09*n.size_m),F=()=>{let e=Math.max(0,...T.filter(e=>e.squashed).map(e=>e.yMax)),t=Et(e,.9*P);v.uSquash.value=t;let n=e=>e.squashed?Wr(e.yMax,t,1):e.yMax,r=0;return T.forEach((e,t)=>{if(t>0){let r=T[t-1];e.off=r.off+Math.max(0,n(r)-e.yMin)+P}r=Math.max(r,e.off+n(e))}),{squash:t,top:r}},{squash:ee,top:te}=F(),I=T.find(e=>e.kind===`feature`),L=qt(p,n.max_height_m),ne=new Float32Array(_);if(E.length){let e=new Float32Array(_),t=new Float32Array(_),r=new Float32Array(_);for(let n of E){let i=n.geometry.attributes.position,a=n.geometry.attributes.featureId;for(let n=0;n<i.count;n+=3){let o=Math.round(a.getX(n));o<0||o>=_||(e[o]+=i.getX(n),t[o]+=i.getZ(n),r[o]++)}}let i=n.size_m*.71;for(let n=0;n<_;n++){let a=r[n]?Math.hypot(e[n]/r[n],t[n]/r[n])/i:.5,o=Math.min(1,(p[n]?.height_m??10)/L.maxH);ne[n]=Math.min(1,.75*a+.25*Math.sqrt(o)+(n*0x9e3779b1>>>0)/2**32*.08)}}let z=y.uFeatB.value,re=z.image.data;sn(p.length?p:[{id:``}],`clay`,L,re);for(let e=0;e<_;e++)re[e*4+3]=ne[e];y.uFeatA.value.image.data.set(re),di(y),y.uFeatA.value.needsUpdate=z.needsUpdate=!0;let ie={ref:e,layers:T,buildings:p,trees:j,stats:L,features:E,treeMeshes:A,get treePick(){return M},ghosts:D,caps:O,ghostClip:C,feature:y,instance:S,pick:si(y,I?.clip?[I.clip]:[]),squash:ee,top:te,featureTop:I?I.yMax:n.max_height_m,bytes:g,complete:s.length===0,rest:()=>B(),parts:()=>ae??=pi(E,p.length)},ae=null,oe=s.length?null:Promise.resolve(),B=()=>oe??=(async()=>{let t=!u&&s.some(e=>n.layers[e].id===`trees`)?a(`trees.json`).then(e=>void j.push(...e)):Promise.resolve();await Promise.all(s.map(async r=>{let i=await _i([St(e,n.layers[r].file)],()=>{})[0];n.layers[r].id===`trees`&&await t;let[a,o]=[T[r].yMin,T[r].yMax];await N(r,i),g+=i.byteLength,ie.bytes=g,(Math.abs(T[r].yMin-a)>.5||Math.abs(T[r].yMax-o)>.5)&&(ie.squash=F().squash)})),ie.complete=!0})().catch(e=>{throw oe=null,e});return ie}var Si={5120:127,5121:255,5122:32767,5123:65535},Ci={9728:M,9729:De,9984:i,9985:Ue,9986:Re,9987:Ye},wi={33071:D,33648:u,10497:w};function Ti(e){if(typeof createImageBitmap>`u`||e.byteLength<20)return null;let t=new DataView(e);if(t.getUint32(0,!0)!==0x46546c67||t.getUint32(16,!0)!==0x4e4f534a)return null;let n=t.getUint32(12,!0),r=JSON.parse(new TextDecoder().decode(new Uint8Array(e,20,n)));if(!r.images?.length||!r.textures?.length||!r.materials||!r.bufferViews)return null;let i=new Set([`name`,`pbrMetallicRoughness`,`doubleSided`,`alphaMode`,`alphaCutoff`,`extras`]),a=20+n+8,o=new Map;for(let[t,n]of r.materials.entries()){if(Object.keys(n).some(e=>!i.has(e)))return null;let s=n.pbrMetallicRoughness;if(s&&(`metallicRoughnessTexture`in s||`extensions`in s))return null;let c=s?.baseColorTexture;if(!c)continue;let l=r.textures[c.index],u=l?r.images[l.source??-1]:void 0;if(c.texCoord||c.extensions||!l||l.extensions||!u||u.uri||u.bufferView==null)return null;let d=r.bufferViews[u.bufferView],f=new Uint8Array(e,a+(d.byteOffset??0),d.byteLength),p=r.samplers?.[l.sampler??-1]??{};o.set(t,createImageBitmap(new Blob([f],{type:u.mimeType??`image/jpeg`}),{premultiplyAlpha:`none`,colorSpaceConversion:`none`}).then(e=>{let t=new ve(e);return t.flipY=!1,t.colorSpace=S,t.magFilter=p.magFilter===9728?M:De,t.minFilter=Ci[p.minFilter??9987]??1008,t.wrapS=wi[p.wrapS??10497]??1e3,t.wrapT=wi[p.wrapT??10497]??1e3,t.generateMipmaps=t.minFilter!==1003&&t.minFilter!==1006,t.needsUpdate=!0,t},()=>null)),delete s.baseColorTexture}if(!o.size)return null;delete r.textures,delete r.images,delete r.samplers;let s=new TextEncoder().encode(JSON.stringify(r)),c=s.length+3&-4,l=new Uint8Array(e,20+n),u=new Uint8Array(20+c+l.length),d=new DataView(u.buffer);return d.setUint32(0,0x46546c67,!0),d.setUint32(4,2,!0),d.setUint32(8,u.length,!0),d.setUint32(12,c,!0),d.setUint32(16,0x4e4f534a,!0),u.set(s,20),u.fill(32,20+s.length,20+c),u.set(l,20+c),{glb:u.buffer,maps:o}}async function Ei(e,t=16384){try{let n=await fetch(e,{headers:{Range:`bytes=0-${t-1}`}});if(!n.ok||!n.body)return null;let r=n.body.getReader(),i=new Uint8Array,a=20,o=-1;for(;i.length<a;){let{done:e,value:t}=await r.read();if(e)break;let n=new Uint8Array(i.length+t.length);if(n.set(i),n.set(t,i.length),i=n,o<0&&i.length>=20){let e=new DataView(i.buffer);if(e.getUint32(0,!0)!==0x46546c67||e.getUint32(16,!0)!==0x4e4f534a)break;o=e.getUint32(12,!0),a=20+o}}return r.cancel().catch(()=>{}),o>=0&&i.length<a&&a>t&&a<=1<<20?Ei(e,a):o<0||i.length<a?null:Di(JSON.parse(new TextDecoder().decode(i.subarray(20,20+o))))}catch{return null}}function Di(e){let t=e.scenes?.[e.scene??0]?.nodes;if(!t||!e.nodes||!e.meshes||!e.accessors)return null;let n=1/0,r=-1/0,i=new H,a=(t,o)=>{let s=e.nodes[t];if(!s||s.extensions?.EXT_mesh_gpu_instancing)return!1;let c=s.matrix?new U().fromArray(s.matrix):new U().compose(new H().fromArray(s.translation??[0,0,0]),new v().fromArray(s.rotation??[0,0,0,1]),new H().fromArray(s.scale??[1,1,1])),l=o.clone().multiply(c);if(s.mesh!=null)for(let t of e.meshes[s.mesh]?.primitives??[]){let a=e.accessors[t.attributes.POSITION];if(!a?.min||!a?.max)return!1;let o=a.normalized?1/(Si[a.componentType]??1):1;for(let e=0;e<8;e++)i.set(e&1?a.max[0]:a.min[0],e&2?a.max[1]:a.min[1],e&4?a.max[2]:a.min[2]).multiplyScalar(o).applyMatrix4(l),n=Math.min(n,i.y),r=Math.max(r,i.y)}return(s.children??[]).every(e=>a(e,l))},o=new U;return!t.every(e=>a(e,o))||!Number.isFinite(n)?null:[n,r]}var Y=e(ot(),1);L.line={worldUnits:{value:1},linewidth:{value:1},resolution:{value:new V},dashOffset:{value:0},dashScale:{value:1},dashSize:{value:1},gapSize:{value:1}},lt.line={uniforms:Se.merge([L.common,L.fog,L.line]),vertexShader:`
		#include <common>
		#include <color_pars_vertex>
		#include <fog_pars_vertex>
		#include <logdepthbuf_pars_vertex>
		#include <clipping_planes_pars_vertex>

		uniform float linewidth;
		uniform vec2 resolution;

		attribute vec3 instanceStart;
		attribute vec3 instanceEnd;

		attribute vec3 instanceColorStart;
		attribute vec3 instanceColorEnd;

		#ifdef WORLD_UNITS

			varying vec4 worldPos;
			varying vec3 worldStart;
			varying vec3 worldEnd;

			#ifdef USE_DASH

				varying vec2 vUv;

			#endif

		#else

			varying vec2 vUv;

		#endif

		#ifdef USE_DASH

			uniform float dashScale;
			attribute float instanceDistanceStart;
			attribute float instanceDistanceEnd;
			varying float vLineDistance;

		#endif

		float trimSegmentAlpha( const in vec4 start, const in vec4 end ) {

			// compute the interpolation factor needed to trim the segment so it terminates
			// between the camera plane and the near plane

			// conservative estimate of the near plane
			float a = projectionMatrix[ 2 ][ 2 ]; // 3nd entry in 3th column
			float b = projectionMatrix[ 3 ][ 2 ]; // 3nd entry in 4th column

			// we need different nearEstimate formula for reversed and default depth buffer
			// a is positive with a reversed depth buffer so it can be used for controlling the code flow
			float nearEstimate = ( a > 0.0 ) ? ( - b / ( a + 1.0 ) ) : ( - 0.5 * b / a );

			return ( nearEstimate - start.z ) / ( end.z - start.z );

		}

		void main() {

			#ifdef USE_COLOR

				vColor.xyz = ( position.y < 0.5 ) ? instanceColorStart : instanceColorEnd;

			#endif

			float aspect = resolution.x / resolution.y;

			// camera space
			vec4 start = modelViewMatrix * vec4( instanceStart, 1.0 );
			vec4 end = modelViewMatrix * vec4( instanceEnd, 1.0 );

			#ifdef USE_DASH

				float lineDistanceStart = dashScale * instanceDistanceStart;
				float lineDistanceEnd = dashScale * instanceDistanceEnd;

			#endif

			#ifdef WORLD_UNITS

				worldStart = start.xyz;
				worldEnd = end.xyz;

			#else

				vUv = uv;

			#endif

			// special case for perspective projection, and segments that terminate either in, or behind, the camera plane
			// clearly the gpu firmware has a way of addressing this issue when projecting into ndc space
			// but we need to perform ndc-space calculations in the shader, so we must address this issue directly
			// perhaps there is a more elegant solution -- WestLangley

			bool perspective = ( projectionMatrix[ 2 ][ 3 ] == - 1.0 ); // 4th entry in the 3rd column

			if ( perspective ) {

				if ( start.z < 0.0 && end.z >= 0.0 ) {

					float alpha = trimSegmentAlpha( start, end );
					end.xyz = mix( start.xyz, end.xyz, alpha );

					#ifdef USE_DASH

						lineDistanceEnd = mix( lineDistanceStart, lineDistanceEnd, alpha );

					#endif

				} else if ( end.z < 0.0 && start.z >= 0.0 ) {

					float alpha = trimSegmentAlpha( end, start );
					start.xyz = mix( end.xyz, start.xyz, alpha );

					#ifdef USE_DASH

						lineDistanceStart = mix( lineDistanceEnd, lineDistanceStart, alpha );

					#endif

				}

			}

			#ifdef USE_DASH

				vLineDistance = ( position.y < 0.5 ) ? lineDistanceStart : lineDistanceEnd;
				vUv = uv;

			#endif

			// clip space
			vec4 clipStart = projectionMatrix * start;
			vec4 clipEnd = projectionMatrix * end;

			// ndc space
			vec3 ndcStart = clipStart.xyz / clipStart.w;
			vec3 ndcEnd = clipEnd.xyz / clipEnd.w;

			// direction
			vec2 dir = ndcEnd.xy - ndcStart.xy;

			// account for clip-space aspect ratio
			dir.x *= aspect;
			dir = normalize( dir );

			#ifdef WORLD_UNITS

				vec3 worldDir = normalize( end.xyz - start.xyz );
				vec3 tmpFwd = perspective ? normalize( mix( start.xyz, end.xyz, 0.5 ) ) : vec3( 0.0, 0.0, - 1.0 );
				vec3 worldUp = normalize( cross( worldDir, tmpFwd ) );
				vec3 worldFwd = cross( worldDir, worldUp );
				worldPos = position.y < 0.5 ? start: end;

				// height offset
				float hw = linewidth * 0.5;
				worldPos.xyz += position.x < 0.0 ? hw * worldUp : - hw * worldUp;

				// don't extend the line if we're rendering dashes because we
				// won't be rendering the endcaps
				#ifndef USE_DASH

					// cap extension
					worldPos.xyz += position.y < 0.5 ? - hw * worldDir : hw * worldDir;

					// add width to the box
					worldPos.xyz += worldFwd * hw;

					// endcaps
					if ( position.y > 1.0 || position.y < 0.0 ) {

						worldPos.xyz -= worldFwd * 2.0 * hw;

					}

				#endif

				// project the worldpos
				vec4 clip = projectionMatrix * worldPos;

				// shift the depth of the projected points so the line
				// segments overlap neatly
				vec3 clipPose = ( position.y < 0.5 ) ? ndcStart : ndcEnd;

				// only shift the depth of vertices in front of the camera (#35137)
				if ( clip.w > 0.0 ) clip.z = clipPose.z * clip.w;

			#else

				vec2 offset = vec2( dir.y, - dir.x );
				// undo aspect ratio adjustment
				dir.x /= aspect;
				offset.x /= aspect;

				// sign flip
				if ( position.x < 0.0 ) offset *= - 1.0;

				// endcaps
				if ( position.y < 0.0 ) {

					offset += - dir;

				} else if ( position.y > 1.0 ) {

					offset += dir;

				}

				// adjust for linewidth
				offset *= linewidth;

				// adjust for clip-space to screen-space conversion // maybe resolution should be based on viewport ...
				offset /= resolution.y;

				// select end
				vec4 clip = ( position.y < 0.5 ) ? clipStart : clipEnd;

				// back to clip space
				offset *= clip.w;

				clip.xy += offset;

			#endif

			gl_Position = clip;

			vec4 mvPosition = ( position.y < 0.5 ) ? start : end; // this is an approximation

			#include <logdepthbuf_vertex>
			#include <clipping_planes_vertex>
			#include <fog_vertex>

		}
		`,fragmentShader:`
		uniform vec3 diffuse;
		uniform float opacity;
		uniform float linewidth;

		#ifdef USE_DASH

			uniform float dashOffset;
			uniform float dashSize;
			uniform float gapSize;

		#endif

		varying float vLineDistance;

		#ifdef WORLD_UNITS

			varying vec4 worldPos;
			varying vec3 worldStart;
			varying vec3 worldEnd;

			#ifdef USE_DASH

				varying vec2 vUv;

			#endif

		#else

			varying vec2 vUv;

		#endif

		#include <common>
		#include <color_pars_fragment>
		#include <fog_pars_fragment>
		#include <logdepthbuf_pars_fragment>
		#include <clipping_planes_pars_fragment>

		vec2 closestLineToLine(vec3 p1, vec3 p2, vec3 p3, vec3 p4) {

			float mua;
			float mub;

			vec3 p13 = p1 - p3;
			vec3 p43 = p4 - p3;

			vec3 p21 = p2 - p1;

			float d1343 = dot( p13, p43 );
			float d4321 = dot( p43, p21 );
			float d1321 = dot( p13, p21 );
			float d4343 = dot( p43, p43 );
			float d2121 = dot( p21, p21 );

			float denom = d2121 * d4343 - d4321 * d4321;

			float numer = d1343 * d4321 - d1321 * d4343;

			mua = numer / denom;
			mua = clamp( mua, 0.0, 1.0 );
			mub = ( d1343 + d4321 * ( mua ) ) / d4343;
			mub = clamp( mub, 0.0, 1.0 );

			return vec2( mua, mub );

		}

		void main() {

			float alpha = opacity;
			vec4 diffuseColor = vec4( diffuse, alpha );

			#include <clipping_planes_fragment>

			#ifdef USE_DASH

				if ( vUv.y < - 1.0 || vUv.y > 1.0 ) discard; // discard endcaps

				if ( mod( vLineDistance + dashOffset, dashSize + gapSize ) > dashSize ) discard; // todo - FIX

			#endif

			#ifdef WORLD_UNITS

				float len;

				if ( isOrthographic ) {

					// View rays are parallel to the z axis so the distance reduces to camera-space XY
					vec2 lineDir = worldEnd.xy - worldStart.xy;
					float t = clamp( dot( worldPos.xy - worldStart.xy, lineDir ) / dot( lineDir, lineDir ), 0.0, 1.0 );
					len = length( worldStart.xy + lineDir * t - worldPos.xy );

				} else {

					// Find the closest points on the view ray and the line segment
					vec3 rayEnd = normalize( worldPos.xyz ) * 1e5;
					vec3 lineDir = worldEnd - worldStart;
					vec2 params = closestLineToLine( worldStart, worldEnd, vec3( 0.0, 0.0, 0.0 ), rayEnd );

					vec3 p1 = worldStart + lineDir * params.x;
					vec3 p2 = rayEnd * params.y;
					vec3 delta = p1 - p2;
					len = length( delta );

				}

				float norm = len / linewidth;

				#ifndef USE_DASH

					#ifdef USE_ALPHA_TO_COVERAGE

						float dnorm = fwidth( norm );
						alpha = 1.0 - smoothstep( 0.5 - dnorm, 0.5 + dnorm, norm );

					#else

						if ( norm > 0.5 ) {

							discard;

						}

					#endif

				#endif

			#else

				#ifdef USE_ALPHA_TO_COVERAGE

					// artifacts appear on some hardware if a derivative is taken within a conditional
					float a = vUv.x;
					float b = ( vUv.y > 0.0 ) ? vUv.y - 1.0 : vUv.y + 1.0;
					float len2 = a * a + b * b;
					float dlen = fwidth( len2 );

					if ( abs( vUv.y ) > 1.0 ) {

						alpha = 1.0 - smoothstep( 1.0 - dlen, 1.0 + dlen, len2 );

					}

				#else

					if ( abs( vUv.y ) > 1.0 ) {

						float a = vUv.x;
						float b = ( vUv.y > 0.0 ) ? vUv.y - 1.0 : vUv.y + 1.0;
						float len2 = a * a + b * b;

						if ( len2 > 1.0 ) discard;

					}

				#endif

			#endif

			#include <logdepthbuf_fragment>
			#include <color_fragment>

			gl_FragColor = vec4( diffuseColor.rgb, alpha );

			#include <tonemapping_fragment>
			#include <colorspace_fragment>
			#include <fog_fragment>
			#include <premultiplied_alpha_fragment>

		}
		`};var Oi=class extends le{constructor(e){super({type:`LineMaterial`,uniforms:Se.clone(lt.line.uniforms),vertexShader:lt.line.vertexShader,fragmentShader:lt.line.fragmentShader,clipping:!0}),this.isLineMaterial=!0,this.setValues(e)}get color(){return this.uniforms.diffuse.value}set color(e){this.uniforms.diffuse.value=e}get worldUnits(){return`WORLD_UNITS`in this.defines}set worldUnits(e){e===!0!==this.worldUnits&&(this.needsUpdate=!0),e===!0?this.defines.WORLD_UNITS=``:delete this.defines.WORLD_UNITS}get linewidth(){return this.uniforms.linewidth.value}set linewidth(e){this.uniforms.linewidth&&(this.uniforms.linewidth.value=e)}get dashed(){return`USE_DASH`in this.defines}set dashed(e){e===!0!==this.dashed&&(this.needsUpdate=!0),e===!0?this.defines.USE_DASH=``:delete this.defines.USE_DASH}get dashScale(){return this.uniforms.dashScale.value}set dashScale(e){this.uniforms.dashScale.value=e}get dashSize(){return this.uniforms.dashSize.value}set dashSize(e){this.uniforms.dashSize.value=e}get dashOffset(){return this.uniforms.dashOffset.value}set dashOffset(e){this.uniforms.dashOffset.value=e}get gapSize(){return this.uniforms.gapSize.value}set gapSize(e){this.uniforms.gapSize.value=e}get opacity(){return this.uniforms.opacity.value}set opacity(e){this.uniforms&&(this.uniforms.opacity.value=e)}get resolution(){return this.uniforms.resolution.value}set resolution(e){this.uniforms.resolution.value.copy(e)}get alphaToCoverage(){return`USE_ALPHA_TO_COVERAGE`in this.defines}set alphaToCoverage(e){this.defines&&(e===!0!==this.alphaToCoverage&&(this.needsUpdate=!0),e===!0?this.defines.USE_ALPHA_TO_COVERAGE=``:delete this.defines.USE_ALPHA_TO_COVERAGE)}},ki=new d,Ai=new H,ji=class extends t{constructor(){super(),this.isLineSegmentsGeometry=!0,this.type=`LineSegmentsGeometry`,this.setIndex([0,2,1,2,3,1,2,4,3,4,5,3,4,6,5,6,7,5]),this.setAttribute(`position`,new B([-1,2,0,1,2,0,-1,1,0,1,1,0,-1,0,0,1,0,0,-1,-1,0,1,-1,0],3)),this.setAttribute(`uv`,new B([-1,2,1,2,-1,1,1,1,-1,-1,1,-1,-1,-2,1,-2],2))}applyMatrix4(e){let t=this.attributes.instanceStart,n=this.attributes.instanceEnd;return t!==void 0&&(t.applyMatrix4(e),n.applyMatrix4(e),t.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}setPositions(e){let t;e instanceof Float32Array?t=e:Array.isArray(e)&&(t=new Float32Array(e));let n=new Ee(t,6,1);return this.setAttribute(`instanceStart`,new $e(n,3,0)),this.setAttribute(`instanceEnd`,new $e(n,3,3)),this.instanceCount=this.attributes.instanceStart.count,this.computeBoundingBox(),this.computeBoundingSphere(),this}setColors(e){let t;e instanceof Float32Array?t=e:Array.isArray(e)&&(t=new Float32Array(e));let n=new Ee(t,6,1);return this.setAttribute(`instanceColorStart`,new $e(n,3,0)),this.setAttribute(`instanceColorEnd`,new $e(n,3,3)),this}fromWireframeGeometry(e){return this.setPositions(e.attributes.position.array),this}fromEdgesGeometry(e){return this.setPositions(e.attributes.position.array),this}fromMesh(e){return this.fromWireframeGeometry(new Oe(e.geometry)),this}fromLineSegments(e){let t=e.geometry;return this.setPositions(t.attributes.position.array),this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new d);let e=this.attributes.instanceStart,t=this.attributes.instanceEnd;e!==void 0&&t!==void 0&&(this.boundingBox.setFromBufferAttribute(e),ki.setFromBufferAttribute(t),this.boundingBox.union(ki))}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new We),this.boundingBox===null&&this.computeBoundingBox();let e=this.attributes.instanceStart,t=this.attributes.instanceEnd;if(e!==void 0&&t!==void 0){let n=this.boundingSphere.center;this.boundingBox.getCenter(n);let r=0;for(let i=0,a=e.count;i<a;i++)Ai.fromBufferAttribute(e,i),r=Math.max(r,n.distanceToSquared(Ai)),Ai.fromBufferAttribute(t,i),r=Math.max(r,n.distanceToSquared(Ai));this.boundingSphere.radius=Math.sqrt(r),isNaN(this.boundingSphere.radius)&&console.error(`THREE.LineSegmentsGeometry.computeBoundingSphere(): Computed radius is NaN. The instanced position data is likely to have NaN values.`,this)}}toJSON(){}},Mi=new Je,Ni=new H,Pi=new H,Fi=new Je,Ii=new Je,Li=new Je,Ri=new H,zi=new U,Bi=new Ce,Vi=new H,Hi=new d,Ui=new We,Wi=new Je,Gi,Ki;function qi(e,t,n){return Wi.set(0,0,-t,1).applyMatrix4(e.projectionMatrix),Wi.multiplyScalar(1/Wi.w),Wi.x=Ki/n.width,Wi.y=Ki/n.height,Wi.applyMatrix4(e.projectionMatrixInverse),Wi.multiplyScalar(1/Wi.w),Math.abs(Math.max(Wi.x,Wi.y))}function Ji(e,t){let n=e.matrixWorld,r=e.geometry,i=r.attributes.instanceStart,a=r.attributes.instanceEnd,o=Math.min(r.instanceCount,i.count);for(let r=0,s=o;r<s;r++){Bi.start.fromBufferAttribute(i,r),Bi.end.fromBufferAttribute(a,r),Bi.applyMatrix4(n);let o=new H,s=new H;Gi.distanceSqToSegment(Bi.start,Bi.end,s,o),s.distanceTo(o)<Ki*.5&&t.push({point:s,pointOnLine:o,distance:Gi.origin.distanceTo(s),object:e,face:null,faceIndex:r,uv:null,uv1:null})}}function Yi(e,t,n){let r=t.projectionMatrix,i=e.material.resolution,a=e.matrixWorld,o=e.geometry,s=o.attributes.instanceStart,c=o.attributes.instanceEnd,l=Math.min(o.instanceCount,s.count),u=-t.near;Gi.at(1,Li),Li.w=1,Li.applyMatrix4(t.matrixWorldInverse),Li.applyMatrix4(r),Li.multiplyScalar(1/Li.w),Li.x*=i.x/2,Li.y*=i.y/2,Li.z=0,Ri.copy(Li),zi.multiplyMatrices(t.matrixWorldInverse,a);for(let t=0,o=l;t<o;t++){if(Fi.fromBufferAttribute(s,t),Ii.fromBufferAttribute(c,t),Fi.w=1,Ii.w=1,Fi.applyMatrix4(zi),Ii.applyMatrix4(zi),Fi.z>u&&Ii.z>u)continue;if(Fi.z>u){let e=Fi.z-Ii.z,t=(Fi.z-u)/e;Fi.lerp(Ii,t)}else if(Ii.z>u){let e=Ii.z-Fi.z,t=(Ii.z-u)/e;Ii.lerp(Fi,t)}Fi.applyMatrix4(r),Ii.applyMatrix4(r),Fi.multiplyScalar(1/Fi.w),Ii.multiplyScalar(1/Ii.w),Fi.x*=i.x/2,Fi.y*=i.y/2,Ii.x*=i.x/2,Ii.y*=i.y/2,Bi.start.copy(Fi),Bi.start.z=0,Bi.end.copy(Ii),Bi.end.z=0;let o=Bi.closestPointToPointParameter(Ri,!0);Bi.at(o,Vi);let l=xe.lerp(Fi.z,Ii.z,o),d=l>=-1&&l<=1,f=Ri.distanceTo(Vi)<Ki*.5;if(d&&f){Bi.start.fromBufferAttribute(s,t),Bi.end.fromBufferAttribute(c,t),Bi.start.applyMatrix4(a),Bi.end.applyMatrix4(a);let r=new H,i=new H;Gi.distanceSqToSegment(Bi.start,Bi.end,i,r),n.push({point:i,pointOnLine:r,distance:Gi.origin.distanceTo(i),object:e,face:null,faceIndex:t,uv:null,uv1:null})}}}var Xi=class extends R{constructor(e=new ji,t=new Oi({color:Math.random()*0xffffff})){super(e,t),this.isLineSegments2=!0,this.type=`LineSegments2`}computeLineDistances(){let e=this.geometry,t=e.attributes.instanceStart,n=e.attributes.instanceEnd,r=new Float32Array(2*t.count);for(let e=0,i=0,a=t.count;e<a;e++,i+=2)Ni.fromBufferAttribute(t,e),Pi.fromBufferAttribute(n,e),r[i]=i===0?0:r[i-1],r[i+1]=r[i]+Ni.distanceTo(Pi);let i=new Ee(r,2,1);return e.setAttribute(`instanceDistanceStart`,new $e(i,1,0)),e.setAttribute(`instanceDistanceEnd`,new $e(i,1,1)),this}raycast(e,t){let n=this.material.worldUnits,r=e.camera;if(r===null&&!n&&console.error(`LineSegments2: "Raycaster.camera" needs to be set in order to raycast against LineSegments2 while worldUnits is set to false.`),n===!1&&(this.material.resolution.x===0||this.material.resolution.y===0))return;let i=e.params.Line2===void 0?0:e.params.Line2.threshold||0;Gi=e.ray;let a=this.matrixWorld,o=this.geometry,s=this.material;Ki=s.linewidth+i,o.boundingSphere===null&&o.computeBoundingSphere(),Ui.copy(o.boundingSphere).applyMatrix4(a);let c;if(c=n?Ki*.5:qi(r,Math.max(r.near,Ui.distanceToPoint(Gi.origin)),s.resolution),Ui.radius+=c,Gi.intersectsSphere(Ui)===!1)return;o.boundingBox===null&&o.computeBoundingBox(),Hi.copy(o.boundingBox).applyMatrix4(a);let l;l=n?Ki*.5:qi(r,Math.max(r.near,Hi.distanceToPoint(Gi.origin)),s.resolution),Hi.expandByScalar(l),Gi.intersectsBox(Hi)!==!1&&(n?Ji(this,t):Yi(this,r,t))}onBeforeRender(e){let t=this.material.uniforms;t&&t.resolution&&(e.getViewport(Mi),this.material.uniforms.resolution.value.set(Mi.z,Mi.w))}},Zi=new H,Qi=class{cell=4;n;h;half;top=0;constructor(e,t){this.half=t/2,this.n=Math.ceil(t/this.cell),this.h=new Float32Array(this.n*this.n);let n=this.n;for(let t of e){let e=t.userData.axonDrawGeometry??t.geometry,r=e.attributes.position.array,i=e.index?.array,a=(i?i.length:r.length/3)/3;for(let e=0;e<a;e++){let t=1/0,a=-1/0,o=1/0,s=-1/0,c=-1/0;for(let n=0;n<3;n++){let l=i?i[e*3+n]:e*3+n,u=r[l*3],d=r[l*3+1],f=r[l*3+2];u<t&&(t=u),u>a&&(a=u),f<o&&(o=f),f>s&&(s=f),d>c&&(c=d)}let l=Math.max(0,Math.floor((t+this.half)/this.cell)),u=Math.min(n-1,Math.floor((a+this.half)/this.cell)),d=Math.max(0,Math.floor((o+this.half)/this.cell)),f=Math.min(n-1,Math.floor((s+this.half)/this.cell));for(let e=d;e<=f;e++)for(let t=l;t<=u;t++){let r=e*n+t;c>this.h[r]&&(this.h[r]=c)}c>this.top&&(this.top=c)}}}at(e,t){let n=Math.floor((e+this.half)/this.cell),r=Math.floor((t+this.half)/this.cell);return n<0||r<0||n>=this.n||r>=this.n?0:this.h[r*this.n+n]}march(e,t,n){if(t.y>=-1e-4)return!1;let r=Math.max(0,(this.top+1-e.y)/t.y),i=Math.hypot(t.x,t.z),a=i>1e-6?this.cell*.5/i:(this.top+1)/-t.y,o=-e.y/t.y;for(let i=0;i<4e3&&r<=o;i++,r+=a){let i=e.x+t.x*r,a=e.y+t.y*r,o=e.z+t.z*r;if(Math.abs(i)>this.half||Math.abs(o)>this.half){if(i>this.half&&t.x>0||i<-this.half&&t.x<0||o>this.half&&t.z>0||o<-this.half&&t.z<0)return!1}else if(a<=this.at(i,o))return n.set(i,a,o),!0}return Math.abs(e.x+t.x*o)>this.half||Math.abs(e.z+t.z*o)>this.half?!1:(n.copy(e).addScaledVector(t,o),!0)}},$i=new H,ea=new H,ta=new H;function na(e,t,n,r,i=7){let a=r.pool??=[];r.length=0;for(let o=0;o<i;o++)for(let s=0;s<i;s++){let c=o/(i-1)*2-1,l=s/(i-1)*2-1;if($i.set(c,l,-1).unproject(e),ea.set(c,l,1).unproject(e).sub($i).normalize(),Math.abs(ea.y)<.001)return null;if($i.sub(n),t.march($i,ea,ta)){let e=r.length,t=a[e]??=new H;r.push(t.copy(ta).add(n))}}return r}var ra=class{rect=null;texel=1;x=new H;y=new H;z=new H;update(e,t,n,r){let i=e.position,a=e.target.position;this.z.subVectors(i,a).normalize(),this.x.crossVectors(e.shadow.camera.up,this.z),this.x.lengthSq()<1e-8&&this.x.set(1,0,0),this.x.normalize(),this.y.crossVectors(this.z,this.x);let o=n;if(t&&t.length){o={l:1/0,r:-1/0,b:1/0,t:-1/0};for(let e of t){Zi.subVectors(e,i);let t=Zi.dot(this.x),n=Zi.dot(this.y);o.l=Math.min(o.l,t),o.r=Math.max(o.r,t),o.b=Math.min(o.b,n),o.t=Math.max(o.t,n)}(o.r-o.l)*(o.t-o.b)>.35*(n.r-n.l)*(n.t-n.b)&&(o=n)}let s=this.rect,c=s&&o.l>=s.l&&o.r<=s.r&&o.b>=s.b&&o.t<=s.t,l=e=>(e.r-e.l)*(e.t-e.b);if(s&&c&&(o===n?s===n||l(s)>=l(n)*.999:l(s)<5*l(o)))return!1;let u;if(o===n)u=n;else{let e=(o.r-o.l)*.3+12,t=(o.t-o.b)*.3+12,n=Math.max(o.r-o.l+2*e,o.t-o.b+2*t),i=n/r,a=(o.l+o.r)/2,s=(o.b+o.t)/2,c=e=>Math.round(e/i)*i;u={l:c(a-n/2),r:c(a-n/2)+n,b:c(s-n/2),t:c(s-n/2)+n}}this.rect=u,this.texel=(u.r-u.l)/r;let d=e.shadow.camera;return d.left=u.l,d.right=u.r,d.bottom=u.b,d.top=u.t,d.updateProjectionMatrix(),!0}reset(){this.rect=null}},ia=new k(`#e5e8eb`),aa=.55,oa=1.6,sa=.85,ca=3.5,la=1,ua=.005,da=.8,fa=.12,pa=`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,ma=`
precision highp float;
varying vec2 vUv;
uniform vec3 uSun;
uniform vec3 uHaze;   // haze colour (linear, absolute), 0 for the clean sky
uniform float uHazeAmt;
uniform float uScale;
uniform float uNightL; // the twilight and night sky's brightness (scene units), 0 while the clean sky is measured
const float pi = 3.141592653589793;
const vec3 totalRayleigh = vec3(5.804542996261093E-6, 1.3562911419845635E-5, 3.0265902468824876E-5);
const vec3 MieConst = vec3(1.8399918514433978E14, 2.7798023919660528E14, 4.0790479543861094E14);
const float cutoffAngle = 1.6110731556870734;
const float steepness = 1.5;
const float EE = 1000.0;
const float rayleighZenithLength = 8.4E3;
const float mieZenithLength = 1.25E3;
float h21(vec2 p) { vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, r = 0.0; for (int i = 0; i < 5; i++) { r += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return r; }
float sunIntensity(float c) { c = clamp(c, -1.0, 1.0); return EE * max(0.0, 1.0 - exp(-((cutoffAngle - acos(c)) / steepness))); }
float rayleighPhase(float c) { return 0.05968310365946075 * (1.0 + c * c); }
float hgPhase(float c, float g) { float g2 = g * g; return 0.07957747154594767 * (1.0 - g2) / pow(1.0 - 2.0 * g * c + g2, 1.5); }
void main() {
  float phi = (vUv.x - 0.5) * 2.0 * pi;
  float el = (vUv.y - 0.5) * pi;
  vec3 d = vec3(cos(el) * cos(phi), sin(el), cos(el) * sin(phi));
  vec3 s = normalize(uSun);
  float sunE = sunIntensity(s.y);
  float sunfade = 1.0 - clamp(1.0 - exp(s.y * 400000.0 / 450000.0), 0.0, 1.0);
  vec3 betaR = totalRayleigh * (${la.toFixed(3)} - (1.0 - sunfade));
  vec3 betaM = 0.434 * (0.2 * ${ca.toFixed(3)} * 10E-18) * MieConst * ${ua.toFixed(4)};
  float zen = acos(max(0.0, d.y));
  float inv = 1.0 / (cos(zen) + 0.15 * pow(93.885 - zen * 180.0 / pi, -1.253));
  vec3 Fex = exp(-(betaR * rayleighZenithLength * inv + betaM * mieZenithLength * inv));
  float cosT = dot(d, s);
  vec3 bRT = betaR * rayleighPhase(cosT * 0.5 + 0.5);
  vec3 bMT = betaM * hgPhase(cosT, ${da.toFixed(3)});
  vec3 Lin = pow(sunE * ((bRT + bMT) / (betaR + betaM)) * (1.0 - Fex), vec3(1.5));
  Lin *= mix(vec3(1.0), pow(sunE * ((bRT + bMT) / (betaR + betaM)) * Fex, vec3(0.5)), clamp(pow(1.0 - s.y, 5.0), 0.0, 1.0));
  vec3 c = (Lin + vec3(0.1) * Fex) * 0.04 + vec3(0.0, 0.0003, 0.00075);
  // a city sky: less saturated than the clean sky, and the haze band along (and below) the horizon
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, ${aa.toFixed(3)});
  float band = pow(clamp(1.0 - max(d.y, 0.0) / 0.45, 0.0, 1.0), 2.2);
  c = mix(c, uHaze, band * uHazeAmt);
  // a few fair-weather clouds (cumulus humilis), lit by the sky's own brightness and the sun: what glass reflects
  // besides the sky's gradient. Off while the clean sky is measured.
  if (uHazeAmt > 0.0 && d.y > 0.0) {
    vec2 cuv = d.xz / (d.y + 0.12) * 1.7;
    float n = fbm(cuv + 3.0);
    float cov = smoothstep(0.58, 0.78, n) * smoothstep(0.0, 0.12, d.y);
    float lit = 0.75 + 0.5 * max(0.0, dot(normalize(vec3(cuv.x, 1.0, cuv.y)), s));
    c = mix(c, uHaze * 1.25 * lit * smoothstep(-0.05, 0.25, s.y), cov * 0.85);
  }
  // the city around the box: a skyline of blocks up to ~15 degrees (what curtain walls low down reflect, and the sky a
  // street wall does not see), lit by the sun on the side facing it. Off while the clean sky is measured.
  if (uHazeAmt > 0.0) {
    float az = phi / (2.0 * pi) + 0.5;
    float blk = floor(az * 180.0);
    float h1 = fract(sin(blk * 12.9898) * 43758.5453);
    float h2 = fract(sin(floor(az * 36.0) * 78.233) * 43758.5453);
    float top = radians(2.0 + 13.0 * h2 * (0.35 + 0.65 * h1));
    if (el < top) {
      vec3 dh = normalize(vec3(d.x, 0.0, d.z));
      vec3 sh = normalize(vec3(s.x, 0.0, s.z) + 1e-5);
      float lit = max(0.0, -dot(dh, sh)) * smoothstep(0.0, 0.15, s.y);
      vec3 alb = mix(vec3(0.20, 0.18, 0.16), vec3(0.32, 0.30, 0.27), fract(h1 * 7.31));
      vec3 city = alb * uHaze * (0.45 + 2.2 * lit);
      c = mix(city, uHaze, 0.35); // a little of the air between
    }
  }
  // after sunset the analytic sky dies away; a city's twilight and night sky takes over: blue twilight overhead
  // fading to a dark night sky, and the warm glow of the city's own lights low down (skyglow)
  float dusk = smoothstep(0.035, -0.035, s.y);
  float dark = smoothstep(-0.03, -0.12, s.y);
  float up = pow(clamp(d.y, 0.0, 1.0), 0.4);
  vec3 twi = mix(vec3(0.70, 0.55, 0.52), vec3(0.22, 0.34, 0.68), up);
  vec3 nite = mix(vec3(0.75, 0.48, 0.30), vec3(0.08, 0.10, 0.20), pow(clamp(d.y, 0.0, 1.0), 0.3));
  vec3 below = vec3(0.36, 0.26, 0.18);
  vec3 ns = d.y >= 0.0 ? mix(twi * 3.0, nite, dark) : below * mix(2.0, 1.0, dark);
  gl_FragColor = vec4(c * uScale + uNightL * dusk * ns, 1.0);
}`,ha=[.2126,.7152,.0722],ga=32,_a=16,X=Math.fround,va=e=>e-Math.floor(e),ya=e=>Math.min(1,Math.max(0,e)),ba=(e,t,n)=>{let r=ya((n-e)/(t-e));return r*r*(3-2*r)},Z=(e,t,n)=>e+(t-e)*n,xa=[5804542996261093e-21,13562911419845635e-21,30265902468824876e-21],Sa=[183999185144339.78,277980239196605.28,407904795438610.94],Ca=1.6110731556870734;function wa(e,t){let n=X(va(X(e*X(.1031)))),r=X(va(X(t*X(.103)))),i=X(va(X(e*X(.0973)))),a=X(X(X(n*X(r+X(33.33)))+X(r*X(i+X(33.33))))+X(i*X(n+X(33.33))));return n=X(n+a),r=X(r+a),i=X(i+a),X(va(X(X(n+r)*i)))}function Ta(e,t){let n=Math.floor(e),r=Math.floor(t),i=e-n,a=t-r;return i=i*i*(3-2*i),a=a*a*(3-2*a),Z(Z(wa(n,r),wa(n+1,r),i),Z(wa(n,r+1),wa(n+1,r+1),i),a)}function Ea(e,t){let n=.5,r=0;for(let i=0;i<5;i++)r+=n*Ta(e,t),e=e*2.03+17.1,t=t*2.03+17.1,n*=.5;return r}var Da=`
precision highp float;
varying vec2 vUv;
const float pi = 3.141592653589793;
void main() {
  float phi = (vUv.x - 0.5) * 2.0 * pi;
  float az = phi / (2.0 * pi) + 0.5;
  float blk = floor(az * 180.0);
  float h1 = fract(sin(blk * 12.9898) * 43758.5453);
  float h2 = fract(sin(floor(az * 36.0) * 78.233) * 43758.5453);
  gl_FragColor = vec4(h1, h2, 0.0, 1.0);
}`;function Oa(e,t){let n=new je(ga,1,{type:h,depthBuffer:!1,generateMipmaps:!1}),r=new le({vertexShader:pa,fragmentShader:Da,depthTest:!1,depthWrite:!1}),i=new Float32Array(128);try{t(r,n),e.readRenderTargetPixels(n,0,0,ga,1,i)}finally{n.dispose(),r.dispose()}let a=new Float32Array(64);for(let e=0;e<ga;e++)a[e*2]=i[e*4],a[e*2+1]=i[e*4+1];return a}function ka(e,t,n,r,i,a){let o=Math.hypot(e.x,e.y,e.z)||1,s=e.x/o,c=e.y/o,l=e.z/o,u=1e3*Math.max(0,1-Math.exp(-((Ca-Math.acos(Math.min(1,Math.max(-1,c))))/1.5))),d=1-ya(1-Math.exp(c*4e5/45e4)),f=xa.map(e=>e*(la-(1-d))),p=Sa.map(e=>.434*(.2*ca*1e-17)*e*ua),m=[t.r,t.g,t.b],h=Math.hypot(s+1e-5,1e-5,l+1e-5),g=(s+1e-5)/h,_=(l+1e-5)/h,v=ba(.035,-.035,c),y=ba(-.03,-.12,c),b=da*da,x=[0,0,0],S=0;for(let e=_a/2;e<_a;e++){let t=((e+.5)/_a-.5)*Math.PI,o=2*Math.PI/ga*(Math.PI/_a)*Math.cos(t);for(let e=0;e<ga;e++){let d=((e+.5)/ga-.5)*2*Math.PI,h=Math.cos(t)*Math.cos(d),C=Math.sin(t),w=Math.cos(t)*Math.sin(d),T=Math.acos(Math.max(0,C)),E=1/(Math.cos(T)+.15*(93.885-T*180/Math.PI)**-1.253),D=h*s+C*c+w*l,O=.05968310365946075*(1+(D*.5+.5)**2),k=.028647889756541152/(1-2*da*D+b)**1.5,A=ya((1-c)**5);for(let e=0;e<3;e++){let t=Math.exp(-(f[e]*8400*E+p[e]*1250*E)),n=(f[e]*O+p[e]*k)/(f[e]+p[e]),r=Math.max(0,u*n*(1-t))**1.5;r*=Z(1,Math.max(0,u*n*t)**.5,A),x[e]=(r+.1*t)*.04+(e===1?3e-4:e===2?75e-5:0)}let j=ha[0]*x[0]+ha[1]*x[1]+ha[2]*x[2],M=ya(1-Math.max(C,0)/.45)**2.2*n;for(let e=0;e<3;e++)x[e]=Z(Z(j,x[e],aa),m[e],M);if(n>0&&C>0){let e=h/(C+.12)*1.7,t=w/(C+.12)*1.7,n=ba(.58,.78,Ea(e+3,t+3))*ba(0,.12,C);if(n>0){let r=Math.hypot(e,1,t),i=1.25*(.75+.5*Math.max(0,(e*s+c+t*l)/r))*ba(-.05,.25,c);for(let e=0;e<3;e++)x[e]=Z(x[e],m[e]*i,n*.85)}}if(n>0){let n=a[e*2];if(t<(2+13*a[e*2+1]*(.35+.65*n))*Math.PI/180){let e=Math.hypot(h,w),t=Math.max(0,-(h/e*g+w/e*_))*ba(0,.15,c),r=va(n*7.31),i=[Z(.2,.32,r),Z(.18,.3,r),Z(.16,.27,r)];for(let e=0;e<3;e++)x[e]=Z(i[e]*m[e]*(.45+2.2*t),m[e],.35)}}let N=ya(C)**.4,P=ya(C)**.3,F=[Z(.7,.22,N),Z(.55,.34,N),Z(.52,.68,N)],ee=[Z(.75,.08,P),Z(.48,.1,P),Z(.3,.2,P)],te=0;for(let e=0;e<3;e++)te+=ha[e]*(x[e]*r+i*v*Z(F[e]*3,ee[e],y));S+=te*Math.sin(t)*o}}return S}var Aa=class{gl;env;irradiance=0;big;pmrem;cube;mat;quad;cam=new A(-1,1,1,-1,0,1);sun=new H(0,-2,0);scale=1;nightL=0;last=-1e9;hashes;constructor(e,t,n){this.gl=e,this.big=new je(512,256,{type:ue,depthBuffer:!1,generateMipmaps:!1}),this.big.texture.mapping=303,this.big.texture.minFilter=this.big.texture.magFilter=De,this.mat=new le({vertexShader:pa,fragmentShader:ma,uniforms:{uSun:{value:new H},uHaze:{value:new k},uHazeAmt:{value:0},uScale:{value:1},uNightL:{value:0}},depthTest:!1,depthWrite:!1}),this.quad=new R(new E(2,2),this.mat),this.quad.frustumCulled=!1,this.pmrem=new be(e),this.hashes=Oa(e,(e,t)=>{this.quad.material=e;try{this.render(t)}finally{this.quad.material=this.mat}}),this.draw(t,!1),this.scale=n/Math.max(1e-6,this.irradiance),this.irradiance=n,this.nightL=fa*n/Math.PI,this.mat.uniforms.uScale.value=this.scale,this.cube=this.pmrem.fromEquirectangular(this.render(this.big)),this.env=this.cube.texture,this.sun.copy(t)}update(e,t=!1){if(e.angleTo(this.sun)<.002)return!1;let n=performance.now();return!t&&n-this.last<100?!1:(this.last=n,this.sun.copy(e),this.draw(e,!0),this.pmrem.fromEquirectangular(this.render(this.big),this.cube),!0)}static transmittance(e,t){let n=Math.acos(Math.max(0,Math.min(1,e.y))),r=1/(Math.cos(n)+.15*Math.max(.001,93.885-n*180/Math.PI)**-1.253),i=[5804542996261093e-21,13562911419845635e-21,30265902468824876e-21],a=[183999185144339.78,277980239196605.28,407904795438610.94],o=.434*(.2*ca*1e-17)*ua,s=e=>Math.exp(-(i[e]*la*8400*r+o*a[e]*1250*r));return t.set(s(0),s(1),s(2))}dispose(){this.big.dispose(),this.cube.dispose(),this.pmrem.dispose(),this.mat.dispose(),this.quad.geometry.dispose()}draw(e,t){let n=this.mat.uniforms,r=n.uHaze.value;n.uSun.value.copy(e);let i=ka(e,r,0,1,0,this.hashes);r.copy(ia).multiplyScalar(i/Math.PI*oa),n.uHazeAmt.value=sa,n.uNightL.value=t?this.nightL:0,n.uScale.value=t?this.scale:1,this.irradiance=ka(e,r,sa,n.uScale.value,n.uNightL.value,this.hashes)}render(e){let t=this.gl,n=t.getRenderTarget(),r=t.xr.enabled,i=t.autoClear;return t.xr.enabled=!1,t.autoClear=!0,t.setRenderTarget(e),t.render(this.quad,this.cam),t.setRenderTarget(n),t.xr.enabled=r,t.autoClear=i,e.texture}},ja=(e,t=400)=>typeof requestIdleCallback==`function`?requestIdleCallback(e,{timeout:t}):setTimeout(e,16);async function Ma(e,t){let n=await fetch(e);if(!n.ok)throw Error(`${e}: ${n.status}`);let r=await n.blob(),i=await createImageBitmap(r,{imageOrientation:`flipY`,premultiplyAlpha:`none`,colorSpaceConversion:`none`}),a=new ve(i);return a.flipY=!1,a.colorSpace=t?S:``,a.generateMipmaps=!0,a.minFilter=Ye,a.magFilter=De,a.needsUpdate=!0,a}async function Na(e,t){let n=await Ma(e,!1);return n.wrapS=n.wrapT=w,n.anisotropy=t,n}function Pa(e=[128,128,128,255]){let t=new T(new Uint8Array(e),1,1,se);return t.needsUpdate=!0,t}var Fa=4,Ia=.35,La=8,Ra=class{base;info;bounds;overviewPx;aniso;gl;slots=[];tiles=new Map;frame=0;grid;constructor(e,t,n,r,i,a,o=null){this.base=e,this.info=t,this.bounds=n,this.overviewPx=r,this.aniso=a,this.gl=o,this.grid=t.grid;for(let e=0;e<Fa;e++)this.slots.push({tex:{value:i},slot:new Je(-1,-1,0,0),key:null,target:0})}url(e,t){return`${this.base}${this.info.dir}/${this.info.pattern.replace(`{col}`,String(e)).replace(`{row}`,String(t))}`}update(e,t){this.frame++;let n=e.slice(0,Fa).map(([e,t])=>`${e},${t}`);for(let[t,n]of e.slice(0,Fa)){let e=`${t},${n}`,r=this.tiles.get(e);if(r||(r={key:e,col:t,row:n,tex:null,loading:!1,used:this.frame},this.tiles.set(e,r)),r.used=this.frame,!r.tex&&!r.loading&&!r.failed){r.loading=!0;let e=r;Ma(this.url(t,n),!0).then(t=>new Promise(n=>{t.anisotropy=this.aniso,t.wrapS=t.wrapT=D;let r=()=>{e.tex=t,hn(2),n()};if(!this.gl)return r();ja(()=>{try{this.gl.initTexture(t)}catch{}r()})})).catch(t=>{console.warn(`photo tile:`,t),e.failed=!0}).finally(()=>e.loading=!1)}}for(let e of this.slots)e.target=e.key&&n.includes(e.key)?1:0;for(let e of n){let t=this.tiles.get(e);if(!t?.tex||this.slots.some(t=>t.key===e))continue;let n=this.slots.find(e=>!e.key||e.target===0&&e.slot.z<=.001);n&&(n.key=e,n.tex.value=t.tex,n.slot.set(t.col,t.row,0,0),n.target=1)}let r=Math.min(1,t/Ia);for(let e of this.slots)e.slot.z+=Math.sign(e.target-e.slot.z)*Math.min(Math.abs(e.target-e.slot.z),r),e.target===0&&e.slot.z<=.001&&e.key&&(e.key=null,e.slot.set(-1,-1,0,0));if(this.tiles.size>La){let e=[...this.tiles.values()].filter(e=>e.tex&&!this.slots.some(t=>t.key===e.key)).sort((e,t)=>e.used-t.used);for(let t of e.slice(0,this.tiles.size-La))t.tex?.dispose(),(t.tex?.image)?.close?.(),this.tiles.delete(t.key)}}wanted(e,t,n){let[r,i,a,o]=this.bounds;if(n*((a-r)/this.overviewPx)<1.6)return[];let s=1/0,c=-1/0,l=1/0,u=-1/0;for(let t of e)s=Math.min(s,t.x),c=Math.max(c,t.x),l=Math.min(l,t.y),u=Math.max(u,t.y);let d=this.grid,f=(a-r)/d,p=(o-i)/d,m=e=>Math.floor((e-r)/f),h=e=>Math.floor((o+e)/p),g=[];for(let e=Math.max(0,m(s));e<=Math.min(d-1,m(c));e++)for(let n=Math.max(0,h(l));n<=Math.min(d-1,h(u));n++){let i=r+(e+.5)*f,a=-(o-(n+.5)*p);g.push({c:e,r:n,d:Math.hypot(i-t.x,a-t.y)})}return g.sort((e,t)=>e.d-t.d).map(e=>[e.c,e.r])}dispose(){for(let e of this.tiles.values())e.tex?.dispose();this.tiles.clear()}},za=2048,Ba=class{target;matrix=new U;cam;bias=new U().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);constructor(e,t){this.target=new je(za,za,{depthBuffer:!0,generateMipmaps:!1}),this.target.depthTexture=new te(za,za,rt),this.target.depthTexture.minFilter=this.target.depthTexture.magFilter=M;let n=e*1.45+t;this.cam=new A(-n,n,n,-n,1,6e3)}render(e,t,n,r){r.updateWorldMatrix(!0,!1);let i=new H().setFromMatrixPosition(r.matrixWorld);this.cam.position.copy(i).addScaledVector(n,3e3),this.cam.up.set(0,1,0),Math.abs(n.y)>.999&&this.cam.up.set(0,0,-1),this.cam.lookAt(i),this.cam.updateMatrixWorld(),this.cam.updateProjectionMatrix(),this.matrix.copy(this.bias).multiply(this.cam.projectionMatrix).multiply(this.cam.matrixWorldInverse).multiply(r.matrixWorld);let a=[];t.traverse(e=>{let t=e;t.isMesh&&t.customDepthMaterial&&(a.push([t,t.material]),t.material=t.customDepthMaterial)});let o=e.getRenderTarget(),s=[e.shadowMap.autoUpdate,e.shadowMap.needsUpdate];e.shadowMap.autoUpdate=e.shadowMap.needsUpdate=!1,e.setRenderTarget(this.target),e.clear(!0,!0,!1),e.render(t,this.cam),e.setRenderTarget(o),[e.shadowMap.autoUpdate,e.shadowMap.needsUpdate]=s;for(let[e,t]of a)e.material=t}dispose(){this.target.depthTexture?.dispose(),this.target.dispose()}},Va=`
uniform sampler2D uPhoto;
uniform vec4 uPhotoBounds;
uniform vec3 uPhotoWB;
uniform sampler2D uTile0;
uniform sampler2D uTile1;
uniform sampler2D uTile2;
uniform sampler2D uTile3;
uniform vec4 uTileSlot[4]; // per slot: col (from the west), row (from the north), weight 0..1, -
uniform float uTileGrid;
uniform sampler2D uLiftMask;
uniform vec3 uLiftR;
uniform vec3 uLiftH;
uniform float uLive;     // 0: as flown (the photo unlit, its own shadows); 1: live sun (the lifted photo, lit)
uniform float uAlbedoK;  // the lifted photo to albedo: pi / (sun + sky irradiance on level ground when it was flown)
uniform float uSky;      // fallback sky brightness, when there is no environment map
uniform vec3 uSunW;      // toward the sun, world
uniform float uDay;      // 1 by day, 0 at night (the sun tool's sun below the horizon)
uniform float uNight;    // 0 by day, 1 once it is dark: the lights in the buildings

uniform sampler2D uTreeShade;
uniform mat4 uTreeShadeM;
uniform float uTreeShadeOn;
float treeShade(vec3 p) {
  if (uTreeShadeOn < 0.5) return 0.0;
  vec4 s = uTreeShadeM * vec4(p, 1.0);
  s.xyz /= s.w;
  if (any(lessThan(s.xy, vec2(0.0))) || any(greaterThan(s.xy, vec2(1.0)))) return 0.0;
  float t = 1.0 / ${za}.0;
  float sh = 0.0;
  for (int i = -1; i <= 1; i++)
    for (int j = -1; j <= 1; j++)
      sh += step(texture2D(uTreeShade, s.xy + vec2(float(i), float(j)) * t).r, s.z - 0.0004);
  return sh / 9.0;
}

// the photo graded as a photographer would grade the flight (a correction of the image, not of what it shows): white
// balanced on its lit surfaces (uPhotoWB, realLook.ts photoWhiteBalance; the shadows were already neutral), a touch of
// contrast around mid grey, the deepest shadows lifted, and a little more colour (1.12; the Blender renders' 1.08).
// As flown (unlit) it sits at the exposure where a white roof in full sun is 0.92 (realLook.ts FULL).
const float RL_FULL = 0.92;
vec3 photoLook(vec3 c) {
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c *= mix(vec3(1.0), uPhotoWB, smoothstep(0.02, 0.12, l));
  vec3 s = sqrt(max(c, 0.0));             // about perceptual
  s = (s - 0.42) * 1.07 + 0.42;           // contrast, pivot at mid grey
  s = max(s, s * 0.85 + 0.05);            // shadows lifted (below ~11 % linear)
  c = s * s;
  l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return max(mix(vec3(l), c, 1.12), 0.0);
}
vec2 photoUV(vec2 xz) {
  return vec2((xz.x - uPhotoBounds.x) / (uPhotoBounds.z - uPhotoBounds.x), (-xz.y - uPhotoBounds.y) / (uPhotoBounds.w - uPhotoBounds.y));
}
// the photo as flown at uv, with explicit gradients (safe inside branches): the full-resolution tile where one is in
float rl_tileHit(vec4 s, vec2 key) { return s.z > 0.0 && abs(s.x - key.x) + abs(s.y - key.y) < 0.5 ? s.z : 0.0; }
vec3 photoGrad(vec2 uv, vec2 dx, vec2 dy) {
  uv = clamp(uv, 0.0, 1.0);
  vec3 c = textureGrad(uPhoto, uv, dx, dy).rgb;
  vec2 g = uv * uTileGrid;
  vec2 cell = min(floor(g), vec2(uTileGrid - 1.0));
  vec2 key = vec2(cell.x, uTileGrid - 1.0 - cell.y); // file rows run from the north
  vec2 t = g - cell;
  vec2 tdx = dx * uTileGrid;
  vec2 tdy = dy * uTileGrid;
  float w0 = rl_tileHit(uTileSlot[0], key);
  float w1 = rl_tileHit(uTileSlot[1], key);
  float w2 = rl_tileHit(uTileSlot[2], key);
  float w3 = rl_tileHit(uTileSlot[3], key);
  if (w0 > 0.0) c = mix(c, textureGrad(uTile0, t, tdx, tdy).rgb, w0);
  else if (w1 > 0.0) c = mix(c, textureGrad(uTile1, t, tdx, tdy).rgb, w1);
  else if (w2 > 0.0) c = mix(c, textureGrad(uTile2, t, tdx, tdy).rgb, w2);
  else if (w3 > 0.0) c = mix(c, textureGrad(uTile3, t, tdx, tdy).rgb, w3);
  return c;
}
// the photo with its shadows lifted (model3d/ortho.py lift(), linear light), times the albedo scale: for live sun
vec3 photoAlbedo(vec3 c, vec2 uv, vec2 dx, vec2 dy) {
  float m = textureGrad(uLiftMask, clamp(uv, 0.0, 1.0), dx, dy).r;
  return photoLook(max((c - uLiftH) * (1.0 + (uLiftR - 1.0) * m) + uLiftH, 0.0)) * uAlbedoK;
}
float rl_hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float rl_noise(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float a = mix(mix(rl_hash(i), rl_hash(i + vec3(1,0,0)), f.x), mix(rl_hash(i + vec3(0,1,0)), rl_hash(i + vec3(1,1,0)), f.x), f.y);
  float b = mix(mix(rl_hash(i + vec3(0,0,1)), rl_hash(i + vec3(1,0,1)), f.x), mix(rl_hash(i + vec3(0,1,1)), rl_hash(i + vec3(1,1,1)), f.x), f.y);
  return mix(a, b, f.z);
}
float rl_fbm(vec3 p) { return 0.6 * rl_noise(p) + 0.3 * rl_noise(p * 2.03) + 0.1 * rl_noise(p * 4.1); }
// the Hue/Saturation/Value node with the hue left alone: saturation and value multiplied
vec3 rl_hsv(vec3 c, float s, float v) { float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); return max(mix(vec3(l), c, s) * v, 0.0); }
// a city sky, for when there is no environment map
vec3 rl_sky(vec3 d) {
  vec3 hor = vec3(0.80, 0.80, 0.78);
  vec3 zen = vec3(0.26, 0.42, 0.68);
  return uSky * mix(hor, zen, pow(max(d.y, 0.0), 0.55));
}
// Box-filtered pulses, so a grid of windows stays sharp up close and turns into its own average far away without
// shimmering. rl_fp: 1 on [a, b] of every unit period, averaged over w periods; rl_fb: one box [a, b], over w.
float rl_pi(float x, float a, float b) { return floor(x) * (b - a) + clamp(fract(x), a, b) - a; }
float rl_fp(float x, float a, float b, float w) { w = max(w, 1e-4); return clamp((rl_pi(x + 0.5 * w, a, b) - rl_pi(x - 0.5 * w, a, b)) / w, 0.0, 1.0); }
float rl_fb(float x, float a, float b, float w) { w = max(w, 1e-4); return clamp((min(x + 0.5 * w, b) - max(x - 0.5 * w, a)) / w, 0.0, 1.0); }
`,Ha=`
// g: the glass point in the room's frame (x across from its left wall, y up from its floor; metres), d: the ray into
// the room (z < 0), W x H x D the room. Returns radiance.
vec3 rl_room(vec2 g, vec3 d, float W, float H, float D, float r1, float r2, float r3, float office) {
  d.z = min(d.z, -0.05);
  float tx = d.x > 0.0 ? (W - g.x) / d.x : g.x / max(-d.x, 1e-4);
  float ty = d.y > 0.0 ? (H - g.y) / d.y : g.y / max(-d.y, 1e-4);
  float tz = D / -d.z;
  float t = min(min(tx, ty), tz);
  vec3 p = vec3(g, 0.0) + d * t;
  float depth = clamp(-p.z / D, 0.0, 1.0);
  vec3 wallC = mix(mix(vec3(0.62, 0.58, 0.52), vec3(0.50, 0.52, 0.54), r1), vec3(0.66, 0.64, 0.60), office);
  vec3 floorC = mix(mix(vec3(0.30, 0.21, 0.14), vec3(0.20, 0.19, 0.18), r2), vec3(0.24, 0.24, 0.25), office);
  vec3 c;
  float lamp = 0.0;
  if (t == tz) {
    c = wallC * 0.9;
    // something against the back wall: a dark shelf, desk or sofa below, a lighter band above
    float fx = p.x / W;
    float furn = step(p.y, mix(0.75, 1.05, r3)) * step(0.15 + 0.3 * r1, fx) * step(fx, 0.55 + 0.4 * r2);
    c = mix(c, mix(vec3(0.12, 0.10, 0.09), vec3(0.30, 0.28, 0.26), r3), furn);
  } else if (t == ty) {
    if (d.y > 0.0) {
      c = vec3(0.78, 0.77, 0.75); // ceiling
      // office ceilings: a grid of light panels
      vec2 q = fract(p.xz / vec2(1.2, 1.2) + r1);
      lamp = office * step(0.25, q.x) * step(q.x, 0.75) * step(0.3, q.y) * step(q.y, 0.7);
    } else {
      c = floorC; // floor
    }
  } else {
    c = wallC; // side walls
  }
  // daylight through the window, falling off into the room; a little bounce everywhere
  float day = uDay * (0.42 / (1.0 + 5.0 * depth * depth)) + 0.015;
  // lamps: offices often by day, homes at night
  float on = step(1.0 - mix(0.12 + 0.3 * office, 0.45, 1.0 - uDay), r3);
  vec3 lampC = mix(vec3(1.0, 0.78, 0.52), vec3(0.95, 0.97, 1.0), office);
  // after dark the eye adapts: a lamp-lit room reads bright against the night
  float lampI = 0.35 + 0.9 * uNight;
  return c * (day + on * lampI * lampC * (1.0 - 0.6 * depth)) + lamp * on * lampC * (1.4 + 1.6 * uNight);
}
`,Ua=`
{
  vec4 p0 = texelFetch(uFacade, ivec2(0, vFidR), 0); // fh gfh ww wh
  vec4 p1 = texelFetch(uFacade, ivec2(1, vFidR), 0); // sill shop seed bay
  vec4 p2 = texelFetch(uFacade, ivec2(2, vFidR), 0); // style fseed cornice
  vec3 cWall = texelFetch(uFacade, ivec2(3, vFidR), 0).rgb;
  vec3 cFrame = texelFetch(uFacade, ivec2(4, vFidR), 0).rgb;
  vec3 cGlass = texelFetch(uFacade, ivec2(5, vFidR), 0).rgb;
  float fh = p0.x, gfh = p0.y, ww = p0.z, wh = p0.w;
  float sill = p1.x, shopOn = p1.y, seed = p1.z, bay = max(p1.w, 0.1);
  float st = p2.x, fseed = p2.y, cornice = p2.z;
  float u = vFA.x, v = vFA.y, uspan = vFA.z, vtop = vFA.w, vbot = vFB.x;
  float kind = vFB.y;
  float tint = vHi > 1.5 ? 0.62 : (vHi > 0.5 ? 0.3 : 0.0);
  // derivatives first: everything below branches
  vec3 dpx = dFdx(vWP);
  vec3 dpy = dFdy(vWP);
  vec2 puv = photoUV(vXZ);
  vec2 pdx = dFdx(puv);
  vec2 pdy = dFdy(puv);
  vec2 uvx = dFdx(vec2(u, v));
  vec2 uvy = dFdy(vec2(u, v));
  float fwu = max(abs(uvx.x) + abs(uvy.x), 1e-4);
  float fwv = max(abs(uvx.y) + abs(uvy.y), 1e-4);
  vec3 nW = normalize(cross(dpx, dpy));
  vec3 Vw = inverseTransformDirection(isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition), viewMatrix);
  rlGN = nW;
  if (kind < 0.5) {
    // a roof: the photo, as flown (unlit) or lifted and lit by the live sun
    vec3 ph = photoGrad(puv, pdx, pdy);
    if (uLive > 0.5) {
      diffuseColor.rgb = mix(mix(photoAlbedo(ph, puv, pdx, pdy), vFeat, 0.7 * uTint), uHi, tint);
      rlRough = 0.92;
    } else {
      rlRoof = 1.0;
      rlPhoto = mix(mix(photoLook(ph) * RL_FULL * mix(vec3(1.0), 1.0 / uLiftR, treeShade(vWP)), vFeat, 0.7 * uTint), uHi, tint);
      diffuseColor.rgb = vec3(0.0);
    }
  } else {
    float curtain = abs(st - 5.0) < 0.5 ? 1.0 : 0.0;
    float garage = abs(st - 6.0) < 0.5 ? 1.0 : 0.0;
    float brick = abs(st - 0.0) < 0.5 ? 1.0 : 0.0;
    float ribbon = abs(st - 4.0) < 0.5 ? 1.0 : 0.0;
    float concrete = (abs(st - 3.0) < 0.5 || ribbon > 0.5 || garage > 0.5) ? 1.0 : 0.0;
    float office = (curtain > 0.5 || ribbon > 0.5 || abs(st - 2.0) < 0.5) ? 1.0 : 0.0;
    float fw = max(fwu, fwv); // metres per pixel
    // the wall's frame: t along u, up, nW out of the wall; the eye and the sun in it
    vec3 tW = normalize(vec3(-nW.z, 0.0, nW.x));
    vec3 Vt = vec3(dot(Vw, tW), Vw.y, dot(Vw, nW));
    vec3 Lt = vec3(dot(uSunW, tW), uSunW.y, dot(uSunW, nW));
    // bays and floors
    float cu = u / bay; float ci = floor(cu);
    float vc = v - gfh; float cv = vc / fh; float fi = floor(cv);
    float fbot = fi * fh + gfh;
    float wtop = (sill + wh) * fh + fbot;
    float wbot = sill * fh + fbot;
    float in_v = (vc > 0.0 && wtop < vtop - 0.45 && wbot > vbot + 0.15 && vtop - vbot > 2.4) ? 1.0 : 0.0;
    float in_u = rl_fb(u, 0.0, uspan, fwu);
    float wu = fwu / bay * 1.2;
    float wv = fwv / fh * 1.2;
    float hw = ww * 0.5;
    float fw_u = 0.07 / bay; float fw_v = 0.07 / fh;
    // close up: the window is set back in the wall. Where the eye ray meets the glass plane, and whether it hits a
    // reveal (jamb, sill, head) on the way.
    float near = (1.0 - smoothstep(0.035, 0.11, fw)) * (1.0 - curtain);
    float recess = mix(0.2, 0.12, max(concrete, office));
    vec2 q = vec2(u, v);
    float reveal = 0.0;
    vec3 revealN = nW;
    float headShade = 0.0;
    float opening = in_u * in_v * rl_fp(cu, 0.5 - hw, 0.5 + hw, wu) * rl_fp(cv, sill, sill + wh, wv);
    if (near > 0.0 && opening > 0.0) {
      float x0 = (ci + 0.5 - hw) * bay, x1 = (ci + 0.5 + hw) * bay;
      vec2 g = q - Vt.xy / max(Vt.z, 0.08) * recess;
      vec4 over = vec4(x0 - g.x, g.x - x1, wbot - g.y, g.y - wtop); // > 0: past that edge
      float m = max(max(over.x, over.y), max(over.z, over.w));
      if (m > 0.0) {
        reveal = near;
        revealN = over.x == m ? tW : (over.y == m ? -tW : (over.z == m ? vec3(0.0, 1.0, 0.0) : vec3(0.0, -1.0, 0.0)));
      } else {
        q = mix(q, g, near);
        // the head and jambs shade the glass from the sun
        if (Lt.z > 0.0) {
          vec2 s = g + Lt.xy / max(Lt.z, 0.05) * recess;
          headShade = near * (s.x < x0 || s.x > x1 || s.y < wbot || s.y > wtop ? 1.0 : 0.0);
        }
      }
    }
    // the window grid at q (on the glass plane when close up), box-filtered over the pixel
    float qcu = q.x / bay; float qci = floor(qcu);
    float qcv = (q.y - gfh) / fh;
    float window = in_u * in_v * rl_fp(qcu, 0.5 - hw, 0.5 + hw, wu) * rl_fp(qcv, sill, sill + wh, wv);
    float mid = ww > 0.55 ? rl_fp(qcu, 0.5 - fw_u * 0.45, 0.5 + fw_u * 0.45, wu) : 0.0;
    float glass = in_u * in_v * rl_fp(qcu, 0.5 - hw + fw_u, 0.5 + hw - fw_u, wu) * rl_fp(qcv, sill + fw_v, sill + wh - fw_v, wv) * (1.0 - mid);
    // storefront
    float shopV = shopOn * in_u * rl_fb(v, 0.35, gfh - 0.7, fwv);
    float shop = shopV * rl_fp(cu, 0.06, 0.94, wu);
    float shopGlass = shopOn * in_u * rl_fb(v, 0.43, gfh - 0.78, fwv) * rl_fp(cu, 0.1, 0.9, wu);
    // curtain wall: mullions at every bay, a spandrel at every floor
    float cwMull = 1.0 - rl_fp(cu, 0.05 / bay, 1.0 - 0.05 / bay, wu);
    float cwSpan = 1.0 - rl_fp(cv, 0.16, 1.0, wv);
    float cwGlass = rl_fb(v, 0.6, vtop - 0.3, fwv) * (1.0 - cwMull) * (1.0 - cwSpan);
    float cwFrame = rl_fb(v, 0.6, 1e5, fwv) * (1.0 - cwGlass);
    float garOpen = window * garage;
    float isGlass = mix(max(glass, shopGlass), cwGlass, curtain) * (1.0 - garage);
    float isFrame = clamp(mix(max(window - glass, shop - shopGlass), cwFrame, curtain) * (1.0 - garage), 0.0, 1.0);
    isGlass *= 1.0 - reveal;
    isFrame *= 1.0 - reveal;
    // per window: blinds, rooms; fades to the average as several windows share a pixel
    float vary = 1.0 - smoothstep(0.3, 0.9, max(wu, wv));
    float rnd = rl_hash(vec3(qci, fi, seed));
    float rnd2 = rl_hash(vec3(fi, qci, seed + 0.5));
    float rnd3 = rl_hash(vec3(qci + 0.37, fi, seed + 2.1));
    float blind = (rnd > 0.82 ? 1.0 : 0.0) * (1.0 - curtain);
    float blindV = qcv - floor(qcv) > sill + wh * (1.0 - rnd2 * 0.8) ? 1.0 : 0.0;
    float blindOn = mix(0.18 * 0.6, blind * blindV, vary) * (1.0 - curtain);
    // the room behind (radiance), and what the glass lets through
    vec3 roomC = vec3(0.04, 0.037, 0.034) * (0.3 + 0.7 * uDay) + vec3(0.03, 0.025, 0.02) * (1.0 - uDay) * 0.4;
    // rooms one to three bays wide, a floor high, 4-7 m deep; each lamp-lit or not as a whole (rl_room's own share),
    // so the lit windows seen from afar are the lit rooms seen close up
    float nb = 1.0 + floor(rl_hash(vec3(fi, seed, 3.3)) * 3.0);
    float ri = floor(qci / nb);
    float rr3 = rl_hash(vec3(ri + 0.5, fi, seed + 6.0));
    float share = mix(0.12 + 0.3 * office, 0.45, 1.0 - uDay);
    // far away, where single windows are under a pixel, the lit share still varies by patch (a few bays across, a
    // couple of floors up), so a lit city reads as scattered light rather than an even glow
    float pu = 4.0 * bay, pv = 2.0 * fh;
    float varyP = 1.0 - smoothstep(0.3, 0.9, max(fwu / pu, fwv / pv) * 1.2);
    float pHash = rl_hash(vec3(floor(u / pu), floor(max(vc, 0.0) / pv), seed + 13.0));
    float patchLit = clamp(share + (pHash - 0.5) * 1.8, 0.0, 1.0);
    float lit = mix(mix(share, patchLit, varyP), step(1.0 - share, rr3), vary);
    // after dark, a lit room's glow through the glass (warm homes, cooler offices), each lamp its own brightness;
    // blinds down glow too, softer. Curtain walls let less through: their rooms are lit brighter to read the same.
    vec3 lampC = mix(vec3(1.0, 0.74, 0.46), vec3(1.0, 0.88, 0.7), office);
    float lampK = mix(0.6, 0.95, office) * mix(1.0, 0.6 + 0.8 * rl_hash(vec3(ri, fi, seed + 8.0)), vary) * mix(1.0, 1.6, curtain);
    roomC += uNight * lit * lampC * lampK;
    float roomNear = (1.0 - smoothstep(0.05, 0.16, fw));
    if (roomNear > 0.0 && isGlass > 0.0) {
      float ru = q.x - ri * nb * bay;
      float fl = q.y - (fi * fh + gfh);
      float rr1 = rl_hash(vec3(ri, fi, seed + 4.0)), rr2 = rl_hash(vec3(fi, ri, seed + 5.0));
      vec3 d = -Vt;
      vec3 rc = rl_room(vec2(ru, fl), d, nb * bay, fh, mix(4.0, 7.0, rr2), rr1, rr2, rr3, office);
      roomC = mix(roomC, rc, roomNear * vary);
    }
    float transmit = mix(0.75, 0.3, curtain); // tinted, coated curtain-wall glass lets less through
    vec3 glassTint = mix(vec3(0.92, 0.95, 0.96), rl_hsv(cGlass, 0.9, 1.6), curtain);
    // wall: brick or stone, weathering, coping, cornice
    vec3 wallCol = cWall;
    // drawn bricks: each its own shade, then their average as they shrink below a pixel
    vec3 b2 = rl_hsv(cWall, 1.05, 0.82);
    vec3 brickAvg = mix(mix(cWall, b2, 0.5), vec3(0.46, 0.45, 0.42), 0.16);
    if (brick > 0.5) {
      float bfar = smoothstep(0.008, 0.03, fw);
      wallCol = brickAvg;
      if (bfar < 1.0) {
        float row = floor(v / 0.075);
        float bx = (u + mod(row, 2.0) * 0.1075) / 0.215;
        float mort = (fract(bx) * 0.215 < 0.012 || fract(v / 0.075) * 0.075 < 0.012) ? 1.0 : 0.0;
        vec3 bc = mix(mix(cWall, b2, rl_hash(vec3(floor(bx), row, fseed))), vec3(0.46, 0.45, 0.42), mort);
        wallCol = mix(bc, brickAvg, bfar);
      }
    }
    // close-up texture (CC0 tiling maps): albedo detail and relief
    float dn = (1.0 - smoothstep(0.025, 0.09, fw)) * uDetailOn;
    vec3 det = vec3(0.5);
    if (dn > 0.0) {
      vec2 o = vec2(fseed * 7.31, fseed * 3.17);
      if (brick > 0.5) det = textureGrad(uDetBrick, vec2(u, v) * uDetScale.x + o, uvx * uDetScale.x, uvy * uDetScale.x).rgb;
      else if (concrete > 0.5) det = textureGrad(uDetConcrete, vec2(u, v) * uDetScale.z + o, uvx * uDetScale.z, uvy * uDetScale.z).rgb;
      else det = textureGrad(uDetStone, vec2(u, v) * uDetScale.y + o, uvx * uDetScale.y, uvy * uDetScale.y).rgb;
      // the texture's own bricks replace the drawn ones close up
      wallCol = mix(wallCol, mix(wallCol, cWall, brick), dn);
      float k = det.r * 2.0;
      wallCol *= mix(1.0, k, dn * mix(0.55, 0.9, brick));
      wallCol = mix(wallCol, vec3(dot(wallCol, vec3(0.2126, 0.7152, 0.0722))) * 1.05, brick * dn * smoothstep(1.15, 1.5, k) * 0.7); // mortar
    }
    // stone mottling and rain streaks: noise finer than a pixel far away, so there its average (and no cost)
    float nfar = smoothstep(0.12, 0.3, fw);
    float stone = nfar < 1.0 ? mix(rl_fbm(vec3(u * 0.9 * 2.5, v * 0.9 * 2.5, fseed * 7.0)), 0.5, nfar) : 0.5;
    wallCol = mix(wallCol, rl_hsv(wallCol, 0.9, 0.82 + stone * 0.3), (1.0 - brick) * 0.25);
    float joints = rl_fp(v / 0.62, 0.0, 0.035, fwv / 0.62);
    wallCol = mix(wallCol, rl_hsv(wallCol, 1.0, 0.7), joints * (1.0 - brick) * 0.35 * (1.0 - concrete));
    // weathering, light: a well-kept city, rain streaks only close up and a little soiling at the base
    float grime = 0.04;
    if (nfar < 1.0) {
      float streak = rl_fbm(vec3(u * 1.3 * 3.0, v * 0.05 * 3.0, fseed * 5.0));
      grime = mix(clamp(streak * 1.6 - 0.55, 0.0, 1.0) * 0.22, 0.04, nfar);
    }
    float low = clamp(1.0 - v / 3.0, 0.0, 1.0);
    wallCol = mix(wallCol, rl_hsv(wallCol, 0.92, 0.72), clamp(grime + low * 0.12, 0.0, 1.0));
    float coping = rl_fb(v, vtop - 0.3, 1e5, fwv);
    wallCol = mix(wallCol, rl_hsv(cWall, 0.6, 1.25), coping * (1.0 - curtain));
    float tall = vtop - vbot > 3.0 ? 1.0 : 0.0;
    float corn = cornice * tall * rl_fb(v, vtop - 1.1, vtop - 0.3, fwv);
    float cornSh = cornice * tall * rl_fb(v, vtop - 1.45, vtop - 1.1, fwv);
    wallCol = mix(wallCol, rl_hsv(cWall, 0.45, 1.55), corn);
    wallCol = mix(wallCol, rl_hsv(cWall, 1.0, 0.35), cornSh * 0.8);
    float belt = cornice * (vc > 0.0 ? 1.0 : 0.0) * rl_fp(cv, 0.0, 0.18 / fh, wv);
    wallCol = mix(wallCol, rl_hsv(cWall, 0.5, 1.3), belt * 0.5);
    vec3 garCol = mix(vec3(0.0844, 0.0844, 0.0844), vec3(0.0908, 0.0844, 0.0723), step(0.6, rnd) * vary + 0.5 * (1.0 - vary));
    wallCol = mix(wallCol, garCol, garOpen);
    vec3 spanCol = rl_hsv(cGlass, 0.7, 0.55);
    // reveals: the wall's own material turned into the opening; the head of each opening a little darker
    vec3 base = mix(wallCol, cFrame, isFrame);
    base = mix(base, spanCol, curtain * cwSpan * (1.0 - cwMull));
    vec3 blindCol = vec3(0.6038, 0.5647, 0.4564);
    base = mix(base, mix(vec3(0.03), blindCol, blindOn), isGlass);
    float headBand = window * (1.0 - curtain) * rl_fp(qcv, sill + wh - 0.16 / fh, sill + wh, wv) * (1.0 - near);
    base *= 1.0 - 0.45 * headBand;
    base *= 1.0 - 0.55 * headShade * max(isFrame, isGlass * blindOn);
    base = mix(base, wallCol * 0.92, reveal);
    float rough = mix(0.78 + brick * 0.1, 0.45, isFrame);
    rough = mix(rough, 0.05, isGlass * (1.0 - blindOn));
    rough = mix(rough, 0.85, reveal);
    // the glass: each pane its own coat strength and a slight tilt, so a tower reflects a patchwork of sky and city
    float panel = rl_hash(vec3(ci, fi, seed + 7.0));
    float panel2 = rl_hash(vec3(fi, ci, seed + 9.0));
    float coat = mix(mix(0.16, 0.38, rnd), mix(0.6, 0.85, panel), curtain);
    coat = mix(mix(0.27, 0.75, curtain), coat, vary) * isGlass * (1.0 - blindOn * 0.5);
    coat += curtain * cwSpan * (1.0 - cwMull) * 0.3; // spandrel glass reflects too
    vec3 tilt = tW * (panel - 0.5) * 0.09 + vec3(0.0, 1.0, 0.0) * (panel2 - 0.5) * 0.07; // panels never quite flush: each catches its own bit of sky and cloud
    rlGN = normalize(nW + tilt * vary + tW * 0.035 * sin(vWP.y * 0.21 + seed) * curtain);
    vec3 refl = mix(vec3(0.42, 0.47, 0.52), rl_hsv(cGlass, 0.35, 1.9) + 0.25, curtain); // clear, low-iron coated glass
    // relief: the texture's normal on the wall, the reveals' own faces
    vec3 n = nW;
    if (dn > 0.0) {
      vec2 nt = (det.gb * 2.0 - 1.0) * dn * mix(0.7, 1.1, brick) * (1.0 - isGlass) * (1.0 - isFrame);
      n = normalize(nW + tW * nt.x + vec3(0.0, nt.y, 0.0));
    }
    n = normalize(mix(n, revealN, reveal));
    rlN = n;
    rlNOn = max(dn, reveal);
    // sky seen from the wall: little down in the street, more up the tower (the Blender renders' path-traced
    // occlusion, which screen-space AO alone does not reach)
    // (raised from the Blender calibration's 0.16-0.6: with the screen-space AO on top, the street walls read muddy)
    rlVis = mix(0.34, 0.75, smoothstep(0.0, 140.0, v)) * (1.0 - 0.35 * reveal);
    rlBounce = (1.0 - 0.5 * smoothstep(20.0, 150.0, v)) * (1.0 - 0.35 * reveal);
    if (kind > 1.5) { base = wallCol * 0.8; coat = 0.0; rough = 0.85; isGlass = 0.0; }
    base = mix(base, vFeat, 0.7 * uTint);
    diffuseColor.rgb = mix(base, uHi, tint);
    rlRough = rough;
    rlCoat = coat * (1.0 - tint);
    rlRefl = refl;
    rlEmit = roomC * mix(glassTint, vec3(0.95), 0.4 * uNight) * transmit * isGlass * (1.0 - blindOn * (1.0 - 0.55 * uNight * lit)) * (1.0 - tint) * (1.0 - uTint * 0.7);
    // a lit shopfront after dark: most shops keep a light on in the window
    rlEmit += uNight * shopGlass * (1.0 - curtain) * step(0.25, rl_hash(vec3(ci, seed, 12.0)) * vary + 0.75 * (1.0 - vary)) * vec3(1.0, 0.82, 0.6) * 0.45 * (1.0 - tint);
  }
}
`,Wa=`
{
  vec3 Vw = inverseTransformDirection(isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition), viewMatrix);
  vec3 r = reflect(-Vw, rlGN);
  r.y = abs(r.y) * 0.6 + 0.12;
  r = normalize(r);
  float fres = pow(1.0 - clamp(dot(rlGN, Vw), 0.0, 1.0), 5.0);
  float coat = clamp(rlCoat + fres * 0.35 * step(0.001, rlCoat), 0.0, 1.0);
  if (coat > 0.001) {
#ifdef ENVMAP_TYPE_PMREM
    vec3 sky = textureLod(envMap, envMapRotation * r, roughnessToMip(0.06)).rgb * envMapIntensity;
    sky = mix(vec3(dot(sky, vec3(0.2126, 0.7152, 0.0722))), sky, 0.6); // through tinted, coated glass: a little greyer
#else
    vec3 sky = rl_sky(r);
#endif
    outgoingLight = mix(outgoingLight, rlRefl * sky, coat) + rlEmit * coat * uNight;
  }
  // roofs as flown: the photo, its own light and shadows
  outgoingLight = mix(outgoingLight, rlPhoto, rlRoof);
}
`,Ga=e=>e===!0?`leaf`:e===!1?`off`:e;async function Ka(e){try{let[t,n]=await Promise.all([fetch(St(e,`canopy.json`)),fetch(St(e,`canopy.png`))]);if(!t.ok||!n.ok)return null;let r=await t.json(),i=await createImageBitmap(await n.blob(),{colorSpaceConversion:`none`,premultiplyAlpha:`none`}),a=i.width,o=(typeof OffscreenCanvas<`u`?new OffscreenCanvas(a,a):Object.assign(document.createElement(`canvas`),{width:a,height:a})).getContext(`2d`);if(!o)return null;o.drawImage(i,0,0);let s=o.getImageData(0,0,a,a).data;i.close();let c=new Float32Array(a*a),l=new Float32Array(a*a),u=new Float32Array(a*a),d=r.encoding.top_unit,f=r.encoding.ground_unit,p=0;for(let e=0;e<a*a;e++)u[e]=s[e*4+2]*f,s[e*4]&&(c[e]=s[e*4]*d,l[e]=s[e*4+1]*d,p=Math.max(p,u[e]+c[e]));return{info:r,n:a,res:r.grid.res_m,top:c,base:l,ground:u,maxTop:p}}catch(e){return console.warn(`canopy:`,e),null}}function qa(e,t,n){let r=e.n*e.res/2,i=Math.floor((t+r)/e.res),a=Math.floor((n+r)/e.res);if(i<0||a<0||i>=e.n||a>=e.n)return null;let o=a*e.n+i;return{top:e.top[o],base:e.base[o],ground:e.ground[o]}}function Ja(e,t){let n=e=>Math.round(e*2)/2,r=e.n*e.res/2,i=[];for(let t=0;t<e.n;t++){let a=-1,o=``,s=0,c=0,l=n=>{a>=0&&i.push(-r+a*e.res,-r+n*e.res,-r+(t+.5)*e.res,s,c),a=-1,o=``};for(let r=0;r<e.n;r++){let i=t*e.n+r;if(!e.top[i]){l(r);continue}let u=n(e.ground[i]+e.base[i]),d=n(e.ground[i]+e.top[i]),f=`${u}|${d}`;f!==o&&(l(r),a=r,o=f,s=u,c=d)}l(e.n)}let a=i.length/5,o=new l(1,1,1),s=new nt(o,t,Math.max(1,a));s.count=a;let c=new U,u=new H,d=new H,f=new v;for(let t=0;t<a;t++){let[n,r,a,o,l]=i.slice(t*5,t*5+5);u.set((n+r)/2,(o+l)/2,a),d.set(r-n,Math.max(.5,l-o),e.res),s.setMatrixAt(t,c.compose(u,f,d))}return s.instanceMatrix.needsUpdate=!0,s.frustumCulled=!1,s.matrixAutoUpdate=!1,s}var Ya=class{w;z;constructor(e){this.w=0x75bcd15+e|0,this.z=987654321-e|0}random(e=1,t=0){this.z=36969*(this.z&65535)+(this.z>>16)|0,this.w=18e3*(this.w&65535)+(this.w>>16)|0;let n=((this.z<<16)+(this.w&65535)>>>0)/4294967296;return(e-t)*n+t}},Xa=new H(0,1,0),Za=new H(1,0,0);function Qa(e){let t=new Ya(e.seed),n=[],r=[],i=[],a=[],o=[],s=[],c=[{origin:new H,orientation:new _,length:e.length[0],radius:e.radius[0],level:0,sections:e.sections[0],segments:e.segments[0]}],l=new v().setFromUnitVectors(Xa,Xa),u=(n,r)=>{let i=e.leaves.size*(1+t.random(e.leaves.sizeVariance,-e.leaves.sizeVariance)),c=e=>{let t=a.length/3;for(let[t,o]of[[-i/2,i],[-i/2,0],[i/2,0],[i/2,i]]){let i=new H(t,o,0).applyEuler(new _(0,e,0)).applyEuler(r).add(n);a.push(i.x,i.y,i.z)}o.push(0,1,0,0,1,0,1,1),s.push(t,t+1,t+2,t,t+2,t+3)};c(0),e.leaves.double&&c(Math.PI/2)},d=(e,t)=>{let n=Math.floor(t*(e.length-1)),r=e[n],i=e[Math.min(n+1,e.length-1)],a=(t-n/(e.length-1))*(e.length-1),o=new H().lerpVectors(r.origin,i.origin,a),s=new v().setFromEuler(r.orientation),c=new v().setFromEuler(i.orientation);return{origin:o,orientation:new _().setFromQuaternion(c.slerp(s,a)),radius:(1-a)*r.radius+a*i.radius}},f=(e,t,n)=>{let r=new v().setFromAxisAngle(Za,t*Math.PI/180),i=new v().setFromAxisAngle(Xa,n),a=new v().setFromEuler(e);return new _().setFromQuaternion(a.multiply(i.multiply(r)))};for(;c.length;){let a=c.shift(),o=n.length/3,s=a.orientation.clone(),p=a.origin.clone(),m=a.length/a.sections/(e.type===`deciduous`?e.levels-1:1),h=[];for(let i=0;i<=a.sections;i++){let o=a.radius;i===a.sections&&a.level===e.levels?o=.001:e.type===`deciduous`?o*=1-e.taper[a.level]*(i/a.sections):o*=1-i/a.sections;for(let e=0;e<=a.segments;e++){let t=2*Math.PI*(e%a.segments)/a.segments,i=new H(Math.cos(t),0,Math.sin(t)).applyEuler(s),c=i.clone().multiplyScalar(o).add(p);n.push(c.x,c.y,c.z),r.push(i.x,i.y,i.z)}h.push({origin:p.clone(),orientation:s.clone(),radius:o}),p.add(new H(0,m,0).applyEuler(s));let c=Math.max(1,1/Math.sqrt(Math.max(o,.001)))*e.gnarliness[a.level];s.x+=t.random(c,-c),s.z+=t.random(c,-c);let u=new v().setFromEuler(s);u.multiply(new v().setFromAxisAngle(Xa,e.twist[a.level])),u.rotateTowards(l,e.force/Math.max(o,.001)),s.setFromQuaternion(u)}let g=a.segments+1;for(let e=0;e<a.sections;e++)for(let t=0;t<a.segments;t++){let n=o+e*g+t,r=n+1;i.push(n,n+g,r,r,n+g,r+g)}if(e.type===`deciduous`){let t=h[h.length-1];a.level<e.levels?c.push({origin:t.origin,orientation:t.orientation,length:e.length[a.level+1],radius:t.radius,level:a.level+1,sections:a.sections,segments:a.segments}):u(t.origin,t.orientation)}if(a.level===e.levels){let n=t.random();for(let r=0;r<e.leaves.count;r++){let i=d(h,t.random(1,e.leaves.start));u(i.origin,f(i.orientation,e.leaves.angle,2*Math.PI*(n+r/e.leaves.count)))}}else if(a.level<e.levels){let n=a.level+1,r=t.random(),i=e.children[a.level];for(let a=0;a<i;a++){let o=t.random(1,e.start[n]),s=d(h,o);c.push({origin:s.origin,orientation:f(s.orientation,e.angle[n],2*Math.PI*(r+a/i)),length:e.length[n]*(e.type===`evergreen`?1-o:1),radius:e.radius[n]*s.radius,level:n,sections:e.sections[n],segments:e.segments[n]})}}}let p=new Le;p.setAttribute(`position`,new B(n,3)),p.setAttribute(`normal`,new B(r,3)),p.setIndex(i);let m=new Le;return m.setAttribute(`position`,new B(a,3)),m.setAttribute(`uv`,new B(o,2)),m.setIndex(s),{branches:p,leaves:m}}var $a=[`broad`,`fine`,`upright`,`conifer`];function eo(e){let t=(e??``).toLowerCase();return/pine|spruce|fir\b|hemlock|cedar|juniper|arborvitae|yew/.test(t)?`conifer`:/pear|ginkgo|hornbeam|columnar|fastigiat|cypress|sweetgum|tulip/.test(t)?`upright`:/honeylocust|honey locust|pagoda|locust|zelkova|cherry|crape|redbud|serviceberry|dogwood/.test(t)?`fine`:`broad`}var Q=(...e)=>e,to=`
#ifdef USE_MAP
{
  vec2 tx = vMapUv * 256.0;
  float lod = max(0.0, 0.5 * log2(max(dot(dFdx(tx), dFdx(tx)), dot(dFdy(tx), dFdy(tx)))));
  diffuseColor.a *= 1.0 + 0.33 * lod;
  diffuseColor.a = clamp((diffuseColor.a - 0.45) / max(fwidth(diffuseColor.a), 1e-4) + 0.5, 0.0, 1.0);
  if (diffuseColor.a < 0.02) discard;
}
#endif
`,no=[.18,.4,.62];function ro(e,t,n,r){let i={seed:n,type:`deciduous`,levels:3,angle:Q(0,46,60,55),children:Q(7,4,3),force:.02,gnarliness:Q(.03,.2,.18,.09),length:Q(40,26,10,5),radius:Q(1.6,.62,.7,.7),sections:Q(6,4,2,1),segments:Q(6,4,3,3),start:Q(0,.3,.3,0),taper:Q(.7,.7,.7,.7),twist:Q(.09,-.07,0,0),leaves:{angle:50,count:5,start:.15,size:4.4,sizeVariance:.35,double:!0}};return e===`fine`?(Object.assign(i,{children:Q(6,4,3),angle:Q(0,52,58,50),length:Q(36,28,11,5),force:0}),i.leaves={...i.leaves,size:3.6,count:5}):e===`upright`?(Object.assign(i,{children:Q(8,4,3),angle:Q(0,24,40,45),length:Q(46,22,8,4),force:.06,start:Q(0,.2,.25,0)}),i.leaves={...i.leaves,size:3.8,count:5,angle:35}):e===`conifer`&&(Object.assign(i,{type:`evergreen`,levels:1,children:Q(38),angle:Q(0,105),length:Q(48,16),radius:Q(1.3,.4),sections:Q(10,3),segments:Q(6,3),start:Q(0,.22),force:-.02,gnarliness:Q(0,.05)}),i.leaves={angle:40,count:9,start:.1,size:5.5,sizeVariance:.3,double:!0}),i.start=[...i.start],i.start[1]=e===`conifer`?r*.6:r,t&&(i.type===`deciduous`?(i.levels=2,i.children=Q(6,0),i.sections=Q(4,2,2),i.segments=Q(4,3,3),i.leaves={...i.leaves,count:4,size:i.leaves.size*3.2,start:0}):(i.children=Q(12),i.sections=Q(5,2),i.segments=Q(4,3),i.leaves={...i.leaves,count:3,size:i.leaves.size*2.2})),i}function io(e,t,n){let{branches:r,leaves:i}=Qa(ro(e,t,e===`broad`?36330:e===`fine`?4127:e===`upright`?9071:5513,n));i.computeBoundingBox(),r.computeBoundingBox();let a=i.boundingBox,o=Math.max(a.max.y,r.boundingBox.max.y),s=Math.max(Math.abs(a.min.x),Math.abs(a.max.x),Math.abs(a.min.z),Math.abs(a.max.z))*.85,c=new U().makeScale(1/s,1/o,1/s);r.applyMatrix4(c),i.applyMatrix4(c);let l=i.attributes.position.array,u=(a.min.y+a.max.y)/2/o,d=Math.max(.15,(a.max.y-a.min.y)/o/2),f=new Float32Array(l.length),p=new H;for(let e=0;e<l.length;e+=12){let t=0,n=0,r=0;for(let i=0;i<4;i++)t+=l[e+i*3]/4,n+=l[e+i*3+1]/4,r+=l[e+i*3+2]/4;p.set(t,(n-u)/d*.8+.25,r).normalize();for(let t=0;t<4;t++)f.set([p.x,p.y,p.z],e+t*3)}i.setAttribute(`normal`,new j(f,3)),i.computeBoundingSphere(),r.computeBoundingSphere();let m=[];for(let e=1;e<l.length;e+=12)m.push(l[e]);return m.sort((e,t)=>e-t),{branches:r,leaves:i,base:m[Math.floor(m.length*.1)]??.3}}function ao(){let e=document.createElement(`canvas`);e.width=e.height=256;let t=e.getContext(`2d`),n=7,i=()=>(n=n*16807%0x7fffffff)/0x7fffffff;t.strokeStyle=`rgb(70,55,40)`,t.lineWidth=3,t.beginPath(),t.moveTo(128,256),t.quadraticCurveTo(115.2,140.8,133.12,30.72),t.stroke();for(let e=0;e<26;e++){let e=i(),n=256*(.5+(i()-.5)*.5*(1-e*.4)),r=256*(.95-e*.85),a=(i()-.5)*2.6+(n<128?-.6:.6),o=256*(.16+i()*.08),s=o*(.38+i()*.15),c=.8+i()*.4,l=Math.round(93*c+i()*12),u=Math.round(122*c+i()*14),d=Math.round(69*c);t.save(),t.translate(n,r),t.rotate(a);let f=t.createLinearGradient(-s,0,s,0);f.addColorStop(0,`rgb(${Math.round(l*.8)},${Math.round(u*.8)},${Math.round(d*.8)})`),f.addColorStop(.5,`rgb(${l},${u},${d})`),f.addColorStop(1,`rgb(${Math.round(l*.9)},${Math.round(u*.92)},${Math.round(d*.9)})`),t.fillStyle=f,t.beginPath(),t.moveTo(0,0),t.bezierCurveTo(s,-o*.25,s*.7,-o*.85,0,-o),t.bezierCurveTo(-s*.7,-o*.85,-s,-o*.25,0,0),t.fill(),t.strokeStyle=`rgba(30,45,20,0.35)`,t.lineWidth=1,t.beginPath(),t.moveTo(0,0),t.lineTo(0,-o*.9),t.stroke(),t.restore()}let a=new r(e);return a.colorSpace=S,a.generateMipmaps=!0,a.minFilter=Ye,a.anisotropy=4,a}function oo(e,t,n=null){let r=new Map;for(let t of e){let e=t.geometry.attributes.featureId?.array;if(!e||!t.isMesh)continue;let n=t.geometry.attributes.position.array,i=/trunk|bark/i.test((t.userData.axonDraw??t.material).name??``);for(let t=0;t<e.length;t++){let a=Math.round(e[t]),o=r.get(a);o||r.set(a,o={x0:1/0,x1:-1/0,z0:1/0,z1:-1/0,top:-1/0,base:1/0});let s=n[t*3],c=n[t*3+1],l=n[t*3+2];c>o.top&&(o.top=c),i?c<o.base&&(o.base=c):(s<o.x0&&(o.x0=s),s>o.x1&&(o.x1=s),l<o.z0&&(o.z0=l),l>o.z1&&(o.z1=l))}}let i=[];for(let[e,a]of[...r].sort((e,t)=>e[0]-t[0])){if(!Number.isFinite(a.x0))continue;let r=Number.isFinite(a.base)?a.base:a.top-10,o=Math.max(2,a.top-r),s=Math.max(1,Math.min(o*.75,Math.max(a.x1-a.x0,a.z1-a.z0)/2)),c=null;if(n){let e=(a.x0+a.x1)/2,t=(a.z0+a.z1)/2,r=n.res,i=0;for(let a=-s;a<=s;a+=r)for(let o=-s;o<=s;o+=r)o*o+a*a<=s*s&&(i=Math.max(i,qa(n,e+o,t+a)?.top??0));if(i>2&&Math.abs(i-o)<.5*o){o=i;let a=1.6*s,l=0;for(let o=-a;o<=a;o+=r)for(let s=-a;s<=a;s+=r)s*s+o*o<=a*a&&(qa(n,e+s,t+o)?.top??0)>.5*i&&l++;l>0&&(s=Math.min(s,Math.max(.7*s,Math.sqrt(l*r*r/Math.PI))));let u=[];for(let a=-s;a<=s;a+=r)for(let o=-s;o<=s;o+=r){let r=o*o+a*a<=s*s?qa(n,e+o,t+a):null;r&&r.top>.5*i&&r.base>0&&u.push(r.base)}u.length&&(c=Math.min(.75,u.sort((e,t)=>e-t)[u.length>>1]/o))}}let l=Math.sin(e*12.9898+1.7)*43758.5453%1;i.push({x:(a.x0+a.x1)/2,z:(a.z0+a.z1)/2,y0:r,h:o,r:s,form:eo(t(e)),tint:Math.abs(l),base:c})}return i}function so(e,t){for(let n of e.planes)if(n.distanceToPoint(t.center)<t.radius)return!1;return!0}var co=class{spots;group=new x;materials=[];sets={};frustum=new Xe;m4=new U;variant;drawn=-1;last=new Float64Array(35).fill(NaN);padded=[];setOf=[];cells=[];matrices;spheres;colors;constructor(e,t,n){this.spots=e,this.group.name=`real-trees`;let r=ao(),i=new f({map:r,color:`#ffffff`,roughness:.92,metalness:0,side:2,alphaTest:.45});i.onBeforeCompile=e=>{ti(e,t,!1),e.fragmentShader=e.fragmentShader.replace(`#include <aomap_fragment>`,`reflectedLight.directSpecular *= 0.15;
reflectedLight.indirectSpecular *= 0.1;
#include <aomap_fragment>`).replace(`#include <alphatest_fragment>`,to).replace(`#include <normal_fragment_begin>`,`#include <normal_fragment_begin>
normal = normalize(vNormal);`).replace(`#include <lights_fragment_end>`,`#include <lights_fragment_end>
reflectedLight.directDiffuse *= 1.25;`)},i.customProgramCacheKey=()=>`axon-real-leaves`;let a=new ct({map:r,alphaTest:.45,side:2});a.onBeforeCompile=e=>{ti(e,t,!1),e.fragmentShader=e.fragmentShader.replace(`#include <alphatest_fragment>`,to)},a.customProgramCacheKey=()=>`axon-real-leaves-depth`;let o=new f({color:`#56493e`,roughness:.92,metalness:0});o.onBeforeCompile=e=>ti(e,t,!1),o.customProgramCacheKey=()=>`axon-real-bark`;let s=new ct;s.onBeforeCompile=e=>ti(e,t,!1),s.customProgramCacheKey=()=>`axon-real-bark-depth`;for(let e of[i,o])e.userData.clip=n,e.clippingPlanes=[],e.clipShadows=!0;this.materials.push(i,o);let c={},l={};for(let t of $a)for(let n of[!1,!0])no.forEach((r,i)=>{if(!e.some(e=>e.form===t))return;let a=io(t,n,r);l[`${t}|${i}|${n}`]=a,n||((c[t]??=[])[i]=a.base)});this.variant=e.map(e=>{if(e.base==null)return 1;let t=c[e.form],n=1;return t.forEach((r,i)=>Math.abs(r-e.base)<Math.abs(t[n]-e.base)&&(n=i)),n});let u={};e.forEach((e,t)=>u[`${e.form}|${this.variant[t]}`]=(u[`${e.form}|${this.variant[t]}`]??0)+1);for(let e of $a)for(let t=0;t<no.length;t++){let n=u[`${e}|${t}`];if(n)for(let r of[!1,!0]){let c=l[`${e}|${t}|${r}`],u=new nt(c.leaves,i,n),d=new nt(c.branches,o,n);u.customDepthMaterial=a,d.customDepthMaterial=s;for(let e of[u,d])e.castShadow=e.receiveShadow=!0,e.frustumCulled=!1,e.count=0,this.group.add(e);u.instanceColor=new F(new Float32Array(n*3),3),this.sets[`${e}|${t}|${r}`]={leaves:u,branches:d,trees:[]}}}let d=new v;this.matrices=e.map((e,t)=>(d.setFromAxisAngle(new H(0,1,0),t*2.399963%(2*Math.PI)),new U().compose(new H(e.x,e.y0,e.z),d,new H(e.r,e.h,e.r)))),this.spheres=e.map(e=>new We(new H(e.x,e.y0+e.h/2,e.z),Math.hypot(e.r,e.h/2))),this.colors=e.map(e=>{let t=e.tint*7.31%1,n=.9+.3*(e.tint*3.17%1);return new k((1.02+.18*t)*n,n,(.85-.15*t)*n)})}viewChanged(e,t,n,r){let i=this.last,a=e.matrixWorldInverse.elements,o=e.projectionMatrix.elements,s=!1;for(let e=0;e<16;e++)Math.abs(a[e]-i[e])<5e-4||(s=!0),Math.abs(o[e]-i[16+e])<5e-5||(s=!0);let c=t.matrixWorld.elements[13];if(Math.abs(c-i[32])<.005&&+!!n===i[33]&&Math.abs(r-i[34])<5e-4||(s=!0),!s)return!1;for(let e=0;e<16;e++)i[e]=a[e],i[16+e]=o[e];return i[32]=c,i[33]=+!!n,i[34]=r,!0}index(){let e=new Map;this.spots.forEach((t,n)=>{let r=this.spheres[n].clone();r.radius+=4+t.h*.8,this.padded.push(r),this.setOf.push([this.sets[`${t.form}|${this.variant[n]}|false`],this.sets[`${t.form}|${this.variant[n]}|true`]]);let i=Math.floor(t.x/60)*100003+Math.floor(t.z/60),a=e.get(i);a||e.set(i,a=[]),a.push(n)});let t=new d,n=new d;for(let r of e.values()){t.makeEmpty();for(let e of r)t.union(this.padded[e].getBoundingBox(n));this.cells.push({sphere:t.getBoundingSphere(new We),trees:r})}}update(e,t,n,r){t.updateWorldMatrix(!0,!1);let i=n*14<70;if(!this.viewChanged(e,t,i,r))return!1;this.cells.length||this.index(),this.m4.multiplyMatrices(e.projectionMatrix,e.matrixWorldInverse).multiply(t.matrixWorld),this.frustum.setFromProjectionMatrix(this.m4);for(let e of Object.values(this.sets))e.trees.length=0;let a=+!!i;for(let e of this.cells){let t=so(this.frustum,e.sphere);if(t||this.frustum.intersectsSphere(e.sphere))for(let n of e.trees)(t||this.frustum.intersectsSphere(this.padded[n]))&&this.setOf[n][a].trees.push(n)}let o=+!!i;for(let e of Object.values(this.sets))for(let t of e.trees)o=(o*31+t+1)%0x7fffffff;if(o===this.drawn)return!1;this.drawn=o;for(let e of Object.values(this.sets))e.trees.forEach((t,n)=>{e.leaves.setMatrixAt(n,this.matrices[t]),e.branches.setMatrixAt(n,this.matrices[t]),e.leaves.setColorAt(n,this.colors[t])}),e.leaves.count=e.branches.count=e.trees.length,e.leaves.instanceMatrix.needsUpdate=e.branches.instanceMatrix.needsUpdate=!0,e.leaves.instanceColor&&(e.leaves.instanceColor.needsUpdate=!0);return!0}setMode(e,t){let n=`${e}|${t}`;if(n===this.mode)return!1;this.mode=n;for(let n of Object.values(this.sets))n.leaves.visible=e,n.leaves.castShadow=n.branches.castShadow=t;return!0}mode=``;triangles(){let e=0;for(let t of Object.values(this.sets))e+=t.trees.length*((t.leaves.geometry.index.count+t.branches.geometry.index.count)/3);return e}},lo=()=>new c({visible:!1}),uo=.92,fo=.06,po=.08,mo=2.5,ho=6;function go(e,t){let n=xe.degToRad(e),r=xe.degToRad(t);return new H(Math.sin(n)*Math.cos(r),Math.sin(r),-Math.cos(n)*Math.cos(r))}var _o=new WeakMap;function vo(e,t){let n=_o.get(e);return n||(n=yo(e,t),n.catch(()=>_o.delete(e)),_o.set(e,n)),n}async function yo(e,t){let n=e.ref,r=n.info.real;if(!r?.photo)return null;let i=Math.min(8,t.capabilities.getMaxAnisotropy()),a=(e,t)=>e.catch(e=>(console.warn(`real look: no ${t}:`,e),null)),o=r.textures??{},[s,c,l,u,d,f]=await Promise.all([Ma(St(n,r.photo),!0),r.facades?fetch(St(n,r.facades)).then(e=>e.ok?e.json():null).then(e=>e?.buildings??[]).catch(()=>[]):Promise.resolve([]),o.brick?a(Na(St(n,o.brick.file),i),`brick texture`):Promise.resolve(null),o.stone?a(Na(St(n,o.stone.file),i),`stone texture`):Promise.resolve(null),o.concrete?a(Na(St(n,o.concrete.file),i),`concrete texture`):Promise.resolve(null),Ka(n)]);s.anisotropy=i,s.wrapS=s.wrapT=D;let p=Math.max(1,e.buildings.length),m=new Float32Array(p),h=new Float32Array(p).fill(1.75);e.buildings.forEach((e,t)=>m[t]=e.ground_m??0),c.forEach((e,t)=>t<p&&(h[t]=e.bay||1.75));let g=r.bounds_local,_=Pa(),v=r.tiles?new Ra(n.base,r.tiles,g,r.px??4096,Pa([0,0,0,255]),i,t):null,y=v?.slots,b=go(r.sun.azimuth_deg,r.sun.elevation_deg),x=r.lift?.2126*r.lift.ratio[0]+.7152*r.lift.ratio[1]+.0722*r.lift.ratio[2]:3,S=1/Math.max(.2,x-1),C=uo*Math.PI/(Math.max(.05,b.y)*(1+S)),w=C*Math.max(.05,b.y),T=w*S,E=new Aa(t,b,T),O=new Ba(Math.max(...r.bounds_local.map(Math.abs)),e.top),k={uPhoto:{value:s},uPhotoBounds:{value:new Je(g[0],g[1],g[2],g[3])},uPhotoWB:{value:xo(s)},uTile0:y?y[0].tex:{value:_},uTile1:y?y[1].tex:{value:_},uTile2:y?y[2].tex:{value:_},uTile3:y?y[3].tex:{value:_},uTileSlot:{value:y?y.map(e=>e.slot):[0,1,2,3].map(()=>new Je(-1,-1,0,0))},uTileGrid:{value:r.tiles?.grid??1},uLiftMask:{value:Pa([0,0,0,255])},uLiftR:{value:new H(...r.lift?.ratio??[1,1,1])},uLiftH:{value:new H(...r.lift?.haze??[0,0,0])},uLive:{value:0},uAlbedoK:{value:uo*Math.PI/(w+T)},uSky:{value:1},uSunW:{value:b.clone()},uDay:{value:1},uNight:{value:0},uBounce:{value:fo*w},uFacade:{value:wo(c,p)},uTint:{value:0},uDetBrick:{value:l??_},uDetStone:{value:u??_},uDetConcrete:{value:d??_},uDetScale:{value:new H(1/(o.brick?.size_m??2),1/(o.stone?.size_m??2),1/(o.concrete?.size_m??2))},uDetailOn:{value:l&&u&&d?1:0},uTreeShade:{value:O.target.depthTexture},uTreeShadeM:{value:O.matrix},uTreeShadeOn:{value:0}},A=null,j=()=>{!A&&r.lift?.mask&&(A=Ma(St(n,r.lift.mask),!1).then(e=>{e.wrapS=e.wrapT=D,k.uLiftMask.value=e}).catch(e=>console.warn(`real look: no lift mask:`,e)))},M=[];for(let t of e.features){let n=await To(t.geometry,m,h),r=t.userData.axonDraw??t.material,i=ko(e.feature,k,r.clippingPlanes??[]);M.push({mesh:t,geometry:n,material:i})}let N=new WeakMap,P=e=>{if(!N.has(e)){let t=e.material,n=!e.isMesh||Array.isArray(e.material)||/ground-side/i.test(e.name)||/ground-side/i.test(t.name??``);N.set(e,n?null:jo(k,!e.geometry.attributes.normal))}return N.get(e)??null},F=new WeakMap,ee=e=>{if(!F.has(e)){let t=e.isMesh&&!Array.isArray(e.material)&&e.geometry.attributes.featureId;F.set(e,t?{material:te,depth:null}:null)}return F.get(e)??null},te=lo(),I=null,L=t=>{let n=t.filter(e=>e.isMesh&&e.geometry.attributes.featureId);if(I||!n.length)return I;let r=n[0].userData.axonDraw??n[0].material;return I=new co(oo(n,t=>e.trees[t]?.species,f),e.instance,r.clippingPlanes??[]),I},R={};for(let e of c)R[e.style]=(R[e.style]??0)+1;return{info:r,photo:s,uniforms:k,buildings:M,groundMaterial:P,treeMaterial:ee,realTrees:L,sunDir:b,env:E.env,sky:E,treeShade:O,sunI:C,eFull:w+T,tiles:v,needLift:j,styles:R}}var bo=.75;function xo(e){let t=new H(1,1,1);try{let n=e.image,r=(typeof OffscreenCanvas<`u`?new OffscreenCanvas(64,64):Object.assign(document.createElement(`canvas`),{width:64,height:64})).getContext(`2d`);if(!r)return t;r.drawImage(n,0,0,64,64);let i=r.getImageData(0,0,64,64).data,a=Array.from({length:256},(e,t)=>t/255<=.04045?t/255/12.92:((t/255+.055)/1.055)**2.4),o=0,s=0,c=0;for(let e=0;e<i.length;e+=4){let t=a[i[e]],n=a[i[e+1]],r=a[i[e+2]];.2126*t+.7152*n+.0722*r<.08||(o+=t,s+=n,c+=r)}if(!(s>0&&o>0&&c>0))return t;let l=e=>Math.min(1.3,Math.max(.8,e)),u=l((s/o)**+bo),d=l((s/c)**+bo),f=.2126*u+.7152+.0722*d;return new H(u/f,1/f,d/f)}catch{return t}}var So={h:0,s:0,l:0};function Co(e,t,n){e.getHSL(So,S);let{h:r,s:i,l:a}=So;return t===`wall`?(r<.12||r>.97)&&i>.18&&a<.6?(r=r>.5?r-1:r,r=Math.max(0,r*.6+.022),i=Math.min(.48,i*.95+.04),a=.17+a*.85):(i*=.6,a=Math.min(.9,a*1.08+.04)):t===`frame`?(i*=.4,(n===`curtain`||n===`ribbon`)&&(a=a*.5+.3)):i=Math.min(.5,i*1.1),e.setHSL(r,i,a,S)}function wo(e,t){let n=new Float32Array(24*t),r=new k;for(let i=0;i<t;i++){let t=e[i],a=i*ho*4;if(!t)n.set([3.5,4,0,0,.3,0,0,1e3,3,0,0,0],a),Co(r.set(`#c7c2b8`),`wall`,`concrete`),n.set([r.r,r.g,r.b,1,r.r,r.g,r.b,1,r.r,r.g,r.b,1],a+12);else{n.set([t.fh,t.gfh,t.ww,t.wh,t.sill,t.shop,t.seed,t.bay,t.id,i*.6180339%1,t.cornice,0],a);for(let[e,i]of[[3,t.wall],[4,t.frame],[5,t.glass]])Co(r.set(i),e===3?`wall`:e===4?`frame`:`glass`,t.style),n.set([r.r,r.g,r.b,1],a+e*4)}}let i=new T(n,ho,t,se,h);return i.minFilter=i.magFilter=M,i.generateMipmaps=!1,i.needsUpdate=!0,i}async function To(e,t,n){let r=performance.now(),i=async()=>{performance.now()-r<8||(await new Promise(e=>setTimeout(e,0)),r=performance.now())},a=e.attributes.position.array,o=e.attributes.featureId.array,s=e.index?e.index.array:null,c=(s?s.length:a.length/3)/3,l=t.length,u=(e,t)=>s?s[e*3+t]:e*3+t,d=new Int32Array(c),f=new Int32Array(c),p=new Map,m=[];for(let e=0;e<c;e++){e&2047||await i();let t=u(e,0),n=u(e,1),r=u(e,2),s=Math.round(o[t]),c=Math.round(o[n]),h=Math.round(o[r]),g=Math.min(l-1,Math.max(0,c===h&&s!==c?c:s));d[e]=g;let _=a[t*3],v=a[t*3+1],y=a[t*3+2],b=a[n*3]-_,x=a[n*3+1]-v,S=a[n*3+2]-y,C=a[r*3]-_,w=a[r*3+1]-v,T=a[r*3+2]-y,E=x*T-S*w,D=S*C-b*T,O=b*w-x*C,k=D/(Math.hypot(E,D,O)||1);if(k>=.4){f[e]=-1;continue}if(k<=-.4){f[e]=-2;continue}let A=Math.hypot(E,O)||1,j=E/A,M=O/A,N=Math.round(Math.atan2(M,j)*180/Math.PI/3),P=Math.round((_*j+y*M)/.4),F=(g*128+(N+64))*2**21+(P+2**20),ee=p.get(F);ee===void 0&&(ee=m.length/2,p.set(F,ee),m.push(-M,j)),f[e]=ee}let h=m.length/2,g=new Float32Array(h).fill(1/0),_=new Float32Array(h).fill(-1/0),v=new Float32Array(h).fill(1/0),y=new Float32Array(h).fill(-1/0);for(let e=0;e<c;e++){e&2047||await i();let n=f[e];if(n<0)continue;let r=t[d[e]];for(let t=0;t<3;t++){let i=u(e,t),o=a[i*3]*m[n*2]+a[i*3+2]*m[n*2+1],s=a[i*3+1]-r;o<g[n]&&(g[n]=o),o>_[n]&&(_[n]=o),s<v[n]&&(v[n]=s),s>y[n]&&(y[n]=s)}}let b=new Float32Array(h),x=new Float32Array(h),S=new Int32Array(h);for(let e=0;e<c;e++)f[e]>=0&&(S[f[e]]=d[e]);for(let e=0;e<h;e++){let t=n[S[e]],r=_[e]-g[e],i=Math.floor(r/t);b[e]=i*t,x[e]=(r-i*t)/2}let C=h+2*l,w=e=>f[e]>=0?f[e]:h+2*d[e]+(f[e]===-1?0:1),T=new Map,E=new Uint32Array(c*3),D=0;for(let e=0;e<c;e++){e&2047||await i();let t=w(e);for(let n=0;n<3;n++){let r=u(e,n)*C+t,i=T.get(r);i===void 0&&(i=D++,T.set(r,i)),E[e*3+n]=i}}let O=new Float32Array(D*3),k=new Float32Array(D),A=new Float32Array(D*4),M=new Float32Array(D*2);for(let e=0;e<c;e++){e&2047||await i();let n=f[e],r=d[e],o=t[r];for(let t=0;t<3;t++){let i=E[e*3+t],s=u(e,t),c=a[s*3],l=a[s*3+1],d=a[s*3+2];O[i*3]=c,O[i*3+1]=l,O[i*3+2]=d,k[i]=r,n>=0?(A[i*4]=c*m[n*2]+d*m[n*2+1]-g[n]-x[n],A[i*4+1]=l-o,A[i*4+2]=b[n],A[i*4+3]=y[n],M[i*2]=v[n],M[i*2+1]=1):(A[i*4+1]=l-o,M[i*2+1]=n===-1?0:2)}}let N=new Le;return N.setAttribute(`position`,new j(O,3)),N.setAttribute(`featureId`,new j(k,1)),N.setAttribute(`facadeA`,new j(A,4)),N.setAttribute(`facadeB`,new j(M,2)),N.setIndex(new j(E,1)),N.computeBoundingBox(),N.computeBoundingSphere(),N}var Eo=`
uniform sampler2D uFacade;
uniform float uTint;
uniform vec3 uHi;
uniform sampler2D uDetBrick;
uniform sampler2D uDetStone;
uniform sampler2D uDetConcrete;
uniform vec3 uDetScale;
uniform float uDetailOn;
varying vec3 vFeat;
varying float vHi;
varying vec4 vFA;
varying vec2 vFB;
varying vec2 vXZ;
varying vec3 vWP;
flat varying int vFidR;
`,Do=`
float rlRough = 0.8;
float rlCoat = 0.0;
vec3 rlRefl = vec3(0.0);
float rlRoof = 0.0;
vec3 rlPhoto = vec3(0.0);
vec3 rlEmit = vec3(0.0);
vec3 rlGN = vec3(0.0, 1.0, 0.0);
vec3 rlN = vec3(0.0, 1.0, 0.0);
float rlNOn = 0.0;
float rlVis = 1.0; // how much of the sky a surface sees (walls deep in the street canyons see little of it)
float rlBounce = 0.0; // 1 on walls: light off the sunlit street and facades across it
uniform float uBounce;
`,Oo=`
#include <normal_fragment_maps>
if (rlNOn > 0.0) normal = normalize(mix(normal, normalize((viewMatrix * vec4(rlN, 0.0)).xyz), rlNOn));
`;function ko(e,t,n){let r=new f({color:`#ffffff`,roughness:.8,metalness:0,flatShading:!0});return r.userData.clip=n,r.clippingPlanes=[],r.clipShadows=!0,r.onBeforeCompile=n=>{Yr(n,e,`real`),Object.assign(n.uniforms,t),n.vertexShader=n.vertexShader.replace(`#include <common>`,`#include <common>
attribute vec4 facadeA;
attribute vec2 facadeB;
varying vec4 vFA;
varying vec2 vFB;
varying vec2 vXZ;
varying vec3 vWP;
flat varying int vFidR;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
vFA = facadeA; vFB = facadeB; vXZ = transformed.xz; vWP = transformed; vFidR = int(featureId + 0.5);`),n.fragmentShader=n.fragmentShader.replace(`#include <common>`,`#include <common>\n${Va}\n${Ha}\n${Eo}\n${Do}`).replace(`#include <color_fragment>`,`#include <color_fragment>\n${Ua}`).replace(`#include <roughnessmap_fragment>`,`#include <roughnessmap_fragment>
roughnessFactor = rlRough;`).replace(`#include <normal_fragment_maps>`,Oo).replace(`#include <emissivemap_fragment>`,`#include <emissivemap_fragment>
totalEmissiveRadiance += rlEmit;`).replace(`#include <lights_fragment_maps>`,`#include <lights_fragment_maps>\niblIrradiance = iblIrradiance * rlVis * vec3(1.0, 1.0, 0.98) + rlBounce * uBounce * (vec3(1.0, 0.98, 0.95) + ${mo.toFixed(2)} * max(0.0, -dot(normalize(rlGN.xz + 1e-5), normalize(uSunW.xz + 1e-5))) * vec3(1.0, 0.96, 0.91));\nradiance *= rlVis;`).replace(`#include <lights_fragment_end>`,`#include <lights_fragment_end>\nreflectedLight.directDiffuse *= 1.0 + ${po.toFixed(3)} * step(0.01, rlBounce) * (1.0 - rlRoof);`).replace(`#include <opaque_fragment>`,`${Wa}\n#include <opaque_fragment>`)},r.customProgramCacheKey=()=>`axon-real-building`+$r(e),ei(e,r),r}function Ao(e,t){let n=e.userData.clip;n&&(e.clippingPlanes?.length??0)>0!==t&&(e.clippingPlanes=t?n:[],e.needsUpdate=!0)}function jo(e,t){let n=new f({color:`#ffffff`,roughness:.95,metalness:0,flatShading:t});return n.onBeforeCompile=t=>{Object.assign(t.uniforms,e),t.vertexShader=t.vertexShader.replace(`#include <common>`,`#include <common>
varying vec3 vP;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
vP = transformed;`),t.fragmentShader=t.fragmentShader.replace(`#include <common>`,`#include <common>\n${Va}\nvarying vec3 vP;\nfloat rlRoof = 0.0;\nvec3 rlPhoto = vec3(0.0);\nvec3 rlLamp = vec3(0.0);`).replace(`#include <color_fragment>`,`#include <color_fragment>
{
  vec2 puv = photoUV(vP.xz);
  vec2 pdx = dFdx(puv);
  vec2 pdy = dFdy(puv);
  vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));
  if (abs(n.y) > 0.5) {
    vec3 ph = photoGrad(puv, pdx, pdy);
    if (uLive > 0.5) {
      diffuseColor.rgb *= photoAlbedo(ph, puv, pdx, pdy);
      // after dark: the streets and squares under street lamps, warm and in pools
      float pool = 0.55 + 0.45 * rl_noise(vec3(vP.xz / 14.0, 0.0));
      rlLamp = uNight * pool * vec3(1.0, 0.78, 0.52) * 0.55;
    }
    else { rlRoof = 1.0; rlPhoto = photoLook(ph) * RL_FULL * mix(vec3(1.0), 1.0 / uLiftR, treeShade(vP)); }
  } else {
    diffuseColor.rgb *= vec3(0.42, 0.41, 0.39) * (0.8 + 0.2 * rl_noise(vP * 3.0));
  }
}`).replace(`#include <lights_fragment_maps>`,`#include <lights_fragment_maps>
iblIrradiance *= 0.5 * vec3(1.0, 1.0, 0.98);
radiance *= 0.5;`).replace(`#include <emissivemap_fragment>`,`#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * rlLamp;`).replace(`#include <opaque_fragment>`,`outgoingLight = mix(outgoingLight, rlPhoto, rlRoof);
#include <opaque_fragment>`)},n.customProgramCacheKey=()=>`axon-real-photo`,n}var Mo=e(he(),1),No=e=>Math.round(Math.min(1,Math.max(0,e))*255);function Po(e,t,n){let r=e.feature.uFeatState.value.image.data,i=t*4;!Number.isInteger(t)||t<0||i+3>=r.length||(n.gone!==void 0&&(r[i]=No(n.gone)),n.ghost!==void 0&&(r[i+1]=No(n.ghost)),di(e.feature,t),Fo(e),mu())}function Fo(e){let t=e.feature.uFeatState.value,n=t.image.data,r=!1;for(let e=1;e<n.length;e+=4)if(n[e]>0){r=!0;break}if(r!==(t.userData.ghost===!0)){t.userData.ghost=r;for(let e of t.userData.mats??[])e.needsUpdate=!0}}async function Io(e){try{let t=await fetch(St(e,`solar.json`));if(!t.ok)return null;let n=await t.json();return Array.isArray(n.bins)&&n.bins.length?n:null}catch{return null}}function Lo(){let e=[30,30,24,24,18,12,6],t=[],n=Math.PI/180;e.forEach((e,r)=>{let i=r*12*n,a=(r+1)*12*n,o=2*Math.PI/e*(Math.sin(a)-Math.sin(i)),s=r*12+6;for(let n=0;n<e;n++)t.push({az:n*360/e,el:s,w:o/Math.PI})}),t.push({az:0,el:90,w:2*Math.PI*(1-Math.sin(84*n))/Math.PI});let r=t.reduce((e,t)=>e+t.w*Math.sin(t.el*n),0);for(let e of t)e.w/=r;return t}var Ro=[`Jan`,`Feb`,`Mar`,`Apr`,`May`,`Jun`,`Jul`,`Aug`,`Sep`,`Oct`,`Nov`,`Dec`],zo=1024,Bo=2048,Vo=4,Ho=2,Uo=8,Wo={ground:2,building:3},Go=`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`,Ko=`
varying vec3 vW;
void main() {
  vec4 p = vec4(position, 1.0);
#ifdef USE_INSTANCING
  p = instanceMatrix * p;
#endif
  vec4 w = modelMatrix * p;
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,qo=`
uniform float uClass;
varying vec3 vW;
void main() {
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
  if (n.y < 0.0) n = -n;
  gl_FragColor = vec4(vW.y, n.x, n.z, uClass);
}`,Jo=`
uniform sampler2D uSunDepth;
uniform mat4 uSunVP;
uniform vec3 uSunDir;
uniform float uLift;
uniform float uBias;
uniform vec2 uShadowTexel;
uniform sampler2D uCanopyDepth;
uniform float uCanopyOn;
uniform float uCanopyT;
float taps(sampler2D map, vec2 st, float d) {
  vec2 o = uShadowTexel * 0.5;
  float lit = step(d, texture2D(map, st + vec2(-o.x, -o.y)).x);
  lit += step(d, texture2D(map, st + vec2(o.x, -o.y)).x);
  lit += step(d, texture2D(map, st + vec2(-o.x, o.y)).x);
  lit += step(d, texture2D(map, st + vec2(o.x, o.y)).x);
  return lit * 0.25;
}
float litAt(vec3 P, vec3 n) {
  if (dot(n, uSunDir) <= 0.0) return 0.0;
  vec4 clip = uSunVP * vec4(P + n * uLift + uSunDir * 0.1, 1.0);
  vec3 ndc = clip.xyz / clip.w;
  vec2 st = ndc.xy * 0.5 + 0.5;
  if (st.x < 0.0 || st.y < 0.0 || st.x > 1.0 || st.y > 1.0) return 1.0;
  float d = ndc.z * 0.5 + 0.5 - uBias;
  float lit = taps(uSunDepth, st, d);
  // in a crown's shade: what the crown lets through (0 in leaf)
  if (uCanopyOn > 0.5) lit *= mix(uCanopyT, 1.0, taps(uCanopyDepth, st, d));
  return lit;
}`,Yo=`
uniform sampler2D uHeight;
uniform float uSize;
varying vec2 vUv;
${Jo}
void main() {
  vec4 h = texture2D(uHeight, vUv);
  if (h.a < 0.5) { gl_FragColor = vec4(0.0); return; }
  vec3 P = vec3((vUv.x - 0.5) * uSize, h.r, (0.5 - vUv.y) * uSize);
  vec3 n = vec3(h.g, sqrt(max(0.0, 1.0 - h.g * h.g - h.b * h.b)), h.b);
  float l = litAt(P, n);
  gl_FragColor = vec4(l, l * max(dot(n, uSunDir), 0.0), 0.0, 0.0);
}`,Xo=`
uniform sampler2D uHeight;
uniform float uSize;
uniform float uW;
uniform vec4 uMask;
varying vec2 vUv;
${Jo}
void main() {
  vec4 h = texture2D(uHeight, vUv);
  if (h.a < 0.5) { gl_FragColor = vec4(0.0); return; }
  vec3 P = vec3((vUv.x - 0.5) * uSize, h.r, (0.5 - vUv.y) * uSize);
  vec3 n = vec3(h.g, sqrt(max(0.0, 1.0 - h.g * h.g - h.b * h.b)), h.b);
  gl_FragColor = uMask * (litAt(P, n) * max(dot(n, uSunDir), 0.0) * uW);
}`,Zo=`
uniform sampler2D uM0;
uniform sampler2D uM1;
uniform sampler2D uM2;
uniform sampler2D uSky;
uniform vec4 uW0;
uniform vec4 uW1;
uniform vec4 uW2;
uniform float uDhi;
varying vec2 vUv;
void main() {
  float v = dot(texture2D(uM0, vUv), uW0) + dot(texture2D(uM1, vUv), uW1) + dot(texture2D(uM2, vUv), uW2) + texture2D(uSky, vUv).r * uDhi;
  gl_FragColor = vec4(v, 0.0, 0.0, 1.0);
}`,Qo=`
uniform vec3 uP;
uniform vec3 uN;
${Jo}
void main() { gl_FragColor = vec4(litAt(uP, uN), 0.0, 0.0, 1.0); }`,$o=`
uniform sampler2D uTex;
uniform vec2 uAt;
void main() { gl_FragColor = texture2D(uTex, uAt); }`;function es(){let e=new Le;return e.setAttribute(`position`,new B([-1,-1,0,3,-1,0,-1,3,0],3)),e.setAttribute(`uv`,new B([0,0,2,0,0,2],2)),e}var ts=class{size;top;geo;canopy=null;solarData=null;settled;isSettled=!1;gl;scene=new de;canopyScene=new de;fallbackTrees=[];heightMats=[];depthMat=new c({colorWrite:!1,side:2});heightRT=null;heightBaseRT=null;baseMeshes=[];scenMeshes=[];scenKey=``;shownScene=`base`;sunRT;canopyRT;sunCam=new A;sunVP=new U;sunAt=``;quadScene=new de;quad;quadCam=new A(-1,1,1,-1,0,1);accum;accumW;combineMat;point;sample;jobs=new Map;order=[];solarJobs=new Map;solarOrder=[];tasks=[];clear=new k;v=new H;disposed=!1;constructor(e,t){this.gl=e;let n=t.ref.info;this.size=n.size_m,this.geo=mt(n);let r=t.layers.find(e=>e.info.id===`trees`);this.top=Math.max(t.featureTop,r?.yMax??0,1)+5;for(let e of[Wo.ground,Wo.building])this.heightMats[e]=new le({vertexShader:Ko,fragmentShader:qo,uniforms:{uClass:{value:e}},side:2});let i=(e,t)=>{if(!e.isMesh||!e.geometry?.attributes.position)return;let n;if(e.isInstancedMesh){let t=e,r=new nt(t.geometry,this.depthMat,t.count);r.instanceMatrix=t.instanceMatrix,n=r}else n=new R(e.geometry,t==null?this.depthMat:this.heightMats[t]);n.frustumCulled=!1,n.matrixAutoUpdate=!1,n.userData.cls=t,t===Wo.building&&this.baseMeshes.push(n),t==null?(this.canopyScene.add(n),this.fallbackTrees.push(n)):this.scene.add(n)};for(let e of t.features)i(e,Wo.building);for(let e of t.layers.find(e=>e.info.id===`ground`)?.meshes??[])i(e,Wo.ground);for(let e of r?.meshes??[])i(e,null);let a=()=>{let e=new je(Bo,Bo,{depthBuffer:!0,depthTexture:new te(Bo,Bo)});return e.texture.generateMipmaps=!1,e};this.sunRT=a(),this.canopyRT=a();let o=()=>({uSunDepth:{value:this.sunRT.depthTexture},uCanopyDepth:{value:this.canopyRT.depthTexture},uCanopyOn:{value:0},uCanopyT:{value:0},uSunVP:{value:this.sunVP},uSunDir:{value:new H(0,1,0)},uLift:{value:1},uBias:{value:0},uShadowTexel:{value:new V(1/Bo,1/Bo)}}),s={depthTest:!1,depthWrite:!1,blending:5,blendEquation:100,blendSrc:201,blendDst:201,blendEquationAlpha:100,blendSrcAlpha:201,blendDstAlpha:201};this.accum=new le({vertexShader:Go,fragmentShader:Yo,uniforms:{...o(),uHeight:{value:null},uSize:{value:this.size}},...s}),this.accumW=new le({vertexShader:Go,fragmentShader:Xo,uniforms:{...o(),uHeight:{value:null},uSize:{value:this.size},uW:{value:0},uMask:{value:new Je}},...s}),this.point=new le({vertexShader:Go,fragmentShader:Qo,uniforms:{...o(),uP:{value:new H},uN:{value:new H(0,1,0)}},depthTest:!1,depthWrite:!1}),this.combineMat=new le({vertexShader:Go,fragmentShader:Zo,uniforms:{uM0:{value:null},uM1:{value:null},uM2:{value:null},uSky:{value:null},uW0:{value:new Je},uW1:{value:new Je},uW2:{value:new Je},uDhi:{value:0}},depthTest:!1,depthWrite:!1}),this.sample=new le({vertexShader:Go,fragmentShader:$o,uniforms:{uTex:{value:null},uAt:{value:new V}},depthTest:!1,depthWrite:!1}),this.quad=new R(es(),this.accum),this.quad.frustumCulled=!1,this.quadScene.add(this.quad),this.settled=Promise.all([Ka(t.ref).then(e=>{if(e&&!this.disposed){this.canopy=e;for(let e of this.fallbackTrees)this.canopyScene.remove(e);this.canopyScene.add(Ja(e,this.depthMat)),this.top=Math.max(this.top,e.maxTop+5),this.sunAt=``}}),Io(t.ref).then(e=>{this.solarData=e})]).then(()=>{this.isSettled=!0})}treeSource(){return this.canopy?`canopy`:this.fallbackTrees.length?`crowns`:`none`}uvOf(e,t){let n=e/this.size+.5,r=.5-t/this.size;return n<-.00048828125||r<-.00048828125||n>1.00048828125||r>1.00048828125?null:[Math.min(1,Math.max(0,n)),Math.min(1,Math.max(0,r))]}draw(e,t,n,r){let i=this.gl,a=i.getRenderTarget(),o=i.autoClear,s=[i.shadowMap.autoUpdate,i.shadowMap.needsUpdate];i.getClearColor(this.clear);let c=i.getClearAlpha();i.shadowMap.autoUpdate=i.shadowMap.needsUpdate=!1,i.autoClear=!1,i.setRenderTarget(e),r&&(i.setClearColor(0,0),i.clear(!0,!0,!1)),i.render(t,n),i.setRenderTarget(a),i.setClearColor(this.clear,c),i.autoClear=o,[i.shadowMap.autoUpdate,i.shadowMap.needsUpdate]=s}clearTarget(e){let t=this.gl,n=t.getRenderTarget();t.getClearColor(this.clear);let r=t.getClearAlpha();t.setRenderTarget(e),t.setClearColor(0,0),t.clear(!0,!1,!1),t.setRenderTarget(n),t.setClearColor(this.clear,r)}height(e=!1){this.scenKey||(e=!1);let t=e?this.heightBaseRT:this.heightRT;if(t)return t;let n=new je(zo,zo,{type:h,format:se,minFilter:M,magFilter:M,depthBuffer:!0});n.texture.generateMipmaps=!1;let r=this.size,i=new A(-r/2,r/2,r/2,-r/2,1,this.top+400);return i.position.set(0,this.top+200,0),i.up.set(0,0,-1),i.lookAt(0,0,0),i.updateMatrixWorld(),this.scene.overrideMaterial=null,this.useScene(e),this.draw(n,this.scene,i,!0),e?this.heightBaseRT=n:this.heightRT=n,n}sunDepth(e,t,n=!1){this.scenKey||(n=!1);let r=`${n?`b`:`s`}#${e.x.toFixed(6)},${e.y.toFixed(6)},${e.z.toFixed(6)},`,i=`${r}${t}`;if(i===this.sunAt)return;let a=this.sunAt.startsWith(r);this.sunAt=i;let o=this.size,s=this.top,c=this.sunCam;if(!a){let t=this.v.set(0,s/2,0);c.position.copy(t).addScaledVector(e,4e3),c.up.set(0,1,0),Math.abs(e.y)>.999&&c.up.set(0,0,-1),c.lookAt(t),c.updateMatrixWorld();let r=c.matrixWorldInverse,i=1/0,a=-1/0,l=1/0,u=-1/0,d=1/0,f=-1/0,p=new H;for(let e of[-o/2,o/2])for(let t of[-2,s])for(let n of[-o/2,o/2])p.set(e,t,n).applyMatrix4(r),i=Math.min(i,p.x),a=Math.max(a,p.x),l=Math.min(l,p.y),u=Math.max(u,p.y),d=Math.min(d,p.z),f=Math.max(f,p.z);c.left=i-2,c.right=a+2,c.bottom=l-2,c.top=u+2,c.near=Math.max(.1,-f-5),c.far=-d+5,c.updateProjectionMatrix(),this.sunVP.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse),this.useScene(n),this.scene.overrideMaterial=this.depthMat,this.draw(this.sunRT,this.scene,c,!0),this.scene.overrideMaterial=null}let l=(c.right-c.left)/Bo,u=(c.top-c.bottom)/Bo,d=t!==`off`&&this.canopyScene.children.length>0;for(let n of[this.accum,this.accumW,this.point]){let r=n.uniforms;r.uSunDir.value.copy(e),r.uLift.value=1.5*Math.max(l,u,.5),r.uBias.value=.15/(c.far-c.near),r.uCanopyOn.value=+!!d,r.uCanopyT.value=t===`bare`?rn:0}d&&(this.canopyScene.overrideMaterial=this.depthMat,this.draw(this.canopyRT,this.canopyScene,c,!0),this.canopyScene.overrideMaterial=null)}hours(e,t,n=!1,r=!1){if(!this.geo||this.disposed)return null;let i=Ga(t),a=r&&!!this.scenKey,o=Pn(e,i)+(a?`|base`:``),s=this.jobs.get(o);if(!s){let t=xt(e,this.geo);if(!Number.isFinite(t.sunrise))return null;let r=Math.max(1,Math.round((t.sunset-t.sunrise)/15)),c=(t.sunset-t.sunrise)/r,l=[];for(let n=0;n<r;n++){let r=jt(kt(e,t.sunrise+(n+.5)*c),this.geo.lat,this.geo.lon);r.el<=0||l.push(new H(...Tt(r,this.geo)))}let u=new je(zo,zo,{type:ue,format:se,minFilter:De,magFilter:De,depthBuffer:!1});u.texture.generateMipmaps=!1;let d,f=new Promise(e=>d=e);s={key:o,date:e,trees:i,dirs:l,stepHours:c/60,dayLength:t.length,sunrise:t.sunrise,sunset:t.sunset,done:-1,rt:u,base:a,ready:!1,view:n,promise:f,resolve:d,used:performance.now()},this.jobs.set(o,s),this.order.push(o),this.evict(),G.getState().report(o,0)}if(s.used=performance.now(),n||(s.view=!1),n&&!s.ready&&this.order[0]!==o){for(let e of this.order){let t=this.jobs.get(e);t&&e!==o&&t.view&&t.done<0&&(t.rt.dispose(),this.jobs.delete(e),G.getState().report(e,null))}this.order=[o,...this.order.filter(e=>e!==o&&this.jobs.has(e))]}return s}evict(){if(this.jobs.size<=Uo)return;let e=[...this.jobs.values()].filter(e=>e.ready).sort((e,t)=>e.used-t.used);for(;this.jobs.size>Uo&&e.length;){let t=e.shift();t.rt.dispose(),this.jobs.delete(t.key),G.getState().report(t.key,null)}}stepJob(e){if(e.done<0){this.clearTarget(e.rt),e.done=0;return}let t=e.dirs[e.done];this.sunDepth(t,e.trees,e.base),this.accum.uniforms.uHeight.value=this.height(e.base).texture,this.quad.material=this.accum,this.draw(e.rt,this.quadScene,this.quadCam,!1),e.done++}solar(e,t=!1){if(!this.geo||this.disposed||!this.solarData)return null;let n=Ga(e),r=gt(n),i=this.solarJobs.get(r);if(!i){let e=this.geo,t=this.solarData,a=[];for(let[n,r,i,o]of t.bins)i>0&&o>0&&a.push({dir:new H(...Tt({az:r,el:i},e)),w:o,month:n});for(let t of Lo())a.push({dir:new H(...Tt({az:t.az,el:t.el},e)),w:t.w,month:-1});let o=()=>{let e=new je(zo,zo,{type:ue,format:se,minFilter:De,magFilter:De,depthBuffer:!1});return e.texture.generateMipmaps=!1,e},s=new je(zo,zo,{type:h,format:se,minFilter:M,magFilter:M,depthBuffer:!1});s.texture.generateMipmaps=!1;let c,l=new Promise(e=>c=e);i={key:r,trees:n,steps:a,done:-1,rts:[o(),o(),o(),o()],out:s,outKey:``,data:t,ready:!1,promise:l,resolve:c,used:performance.now()},this.solarJobs.set(r,i),this.solarOrder.push(r),G.getState().report(r,0);let u=[...this.solarJobs.values()].filter(e=>e.ready&&e.key!==r).sort((e,t)=>e.used-t.used);for(;this.solarJobs.size>2&&u.length;){let e=u.shift();for(let t of[...e.rts,e.out])t.dispose();this.solarJobs.delete(e.key),G.getState().report(e.key,null)}}return i.used=performance.now(),t&&this.solarOrder[0]!==r&&(this.solarOrder=[r,...this.solarOrder.filter(e=>e!==r)]),i}stepSolar(e){if(e.done<0){for(let t of e.rts)this.clearTarget(t);e.done=0;return}let t=e.steps[e.done];this.sunDepth(t.dir,e.trees);let n=this.accumW.uniforms;n.uHeight.value=this.height().texture,n.uW.value=t.w;let r;if(t.month<0)n.uMask.value.set(1,0,0,0),r=e.rts[3];else{let i=t.month-1;n.uMask.value.set(+(i%4==0),+(i%4==1),+(i%4==2),+(i%4==3)),r=e.rts[Math.floor(i/4)]}this.quad.material=this.accumW,this.draw(r,this.quadScene,this.quadCam,!1),e.done++}combine(e,t){let n=e.data.monthly_kwh,r=String(t),i=e=>+(t===0||t===e),a=t===0?e.data.annual_kwh.ghi:n.ghi[t-1];if(e.outKey===r||!e.ready)return a;let o=this.combineMat.uniforms;return o.uM0.value=e.rts[0].texture,o.uM1.value=e.rts[1].texture,o.uM2.value=e.rts[2].texture,o.uSky.value=e.rts[3].texture,o.uW0.value.set(i(1),i(2),i(3),i(4)),o.uW1.value.set(i(5),i(6),i(7),i(8)),o.uW2.value.set(i(9),i(10),i(11),i(12)),o.uDhi.value=t===0?n.dhi.reduce((e,t)=>e+t,0):n.dhi[t-1],this.quad.material=this.combineMat,this.draw(e.out,this.quadScene,this.quadCam,!0),e.outKey=r,a}async solarAt(e,t,n){let r=this.solar(e);if(!r||(await r.promise,this.disposed||!this.solarJobs.has(r.key)))return null;let i=await Promise.all(r.rts.map(e=>this.sampleAt(()=>e.texture,t,n)));if(i.some(e=>!e))return null;let a=i[3][0],o=r.data.monthly_kwh.dhi.map((e,t)=>{let n=i[Math.floor(t/4)][t%4],r=a*e;return{direct:n,diffuse:r,total:n+r}});return{months:o,svf:a,year:o.reduce((e,t)=>e+t.total,0),job:r}}async read(e){let t=new je(1,1,{type:h,format:se,depthBuffer:!1}),n=new Float32Array(4);try{e(t),await this.gl.readRenderTargetPixelsAsync(t,0,0,1,1,n)}finally{t.dispose()}return n}sampleAt(e,t,n){let r=this.uvOf(t,n);return r?new Promise((t,n)=>{this.tasks.push({run:()=>{this.read(t=>{this.sample.uniforms.uTex.value=e(),this.sample.uniforms.uAt.value.set(r[0],r[1]),this.quad.material=this.sample,this.draw(t,this.quadScene,this.quadCam,!0)}).then(t,n)},cancel:()=>t(null)})}):Promise.resolve(null)}async topAt(e,t){let n=await this.sampleAt(()=>this.height().texture,e,t);return!n||n[3]<.5?{h:NaN,nx:0,nz:0,kind:`none`}:{h:n[0],nx:n[1],nz:n[2],kind:Math.round(n[3])===Wo.building?`roof`:`ground`}}async hoursAt(e,t,n,r){for(let i=0;i<3&&!this.disposed;i++){let i=this.hours(e,t);if(!i||(await i.promise,this.disposed))return null;if(!this.jobs.has(i.key))continue;let a=await this.sampleAt(()=>i.rt.texture,n,r);if(a)return{hours:a[0]*i.stepHours,job:i};if(!this.uvOf(n,r))return null}return null}litAt(e,t,n,r){if(n.y<=0)return Promise.resolve(0);let i=n.clone(),a=Ga(r);return new Promise((n,r)=>{this.tasks.push({run:()=>{this.read(n=>{this.sunDepth(i,a),this.point.uniforms.uP.value.set(e.x,e.y,e.z),this.point.uniforms.uN.value.copy(t),this.quad.material=this.point,this.draw(n,this.quadScene,this.quadCam,!0)}).then(e=>n(e[0]),r)},cancel:()=>r(Error(`shadow engine closed`))})})}setScenario(e){if(this.disposed)return;let t=[...new Set(e.gone)].sort((e,t)=>e-t),n=t.length||e.extras.length?`${t.join(`,`)}|${e.extras.map(e=>e.geometry.uuid).join(`,`)}`:``;if(n===this.scenKey)return;let r=this.scenKey;for(let e of this.scenMeshes)this.scene.remove(e),e.userData.own&&e.geometry.dispose();if(this.scenMeshes=[],this.scenKey=n,n){let n=new Set(t);for(let e of this.baseMeshes){let t=ss(e.geometry,n),r=new R(t,this.heightMats[Wo.building]);r.userData.own=t!==e.geometry,this.scenMeshes.push(r)}for(let t of e.extras){let e=new R(t.geometry,this.heightMats[Wo.building]);t.geometry.computeBoundingBox(),this.top=Math.max(this.top,(t.geometry.boundingBox?.max.y??0)+5),this.scenMeshes.push(e)}for(let e of this.scenMeshes)e.frustumCulled=!1,e.matrixAutoUpdate=!1,e.userData.cls=Wo.building,e.visible=!1,this.scene.add(e)}for(let e of[...this.jobs.values()])e.base||(!r&&n&&e.ready?(this.jobs.delete(e.key),G.getState().report(e.key,null),e.key+=`|base`,e.base=!0,this.jobs.set(e.key,e),G.getState().report(e.key,1)):this.dropJob(e));if(!n)for(let e of[...this.jobs.values()])e.base&&(e.ready?(this.jobs.delete(e.key),G.getState().report(e.key,null),e.key=e.key.replace(/\|base$/,``),e.base=!1,this.jobs.set(e.key,e),G.getState().report(e.key,1)):this.dropJob(e));this.order=this.order.filter(e=>this.jobs.has(e));for(let e of[...this.solarJobs.values()]){e.ready||e.resolve(e);for(let t of[...e.rts,e.out])t.dispose();this.solarJobs.delete(e.key),G.getState().report(e.key,null)}this.solarOrder=[],!r&&n?(this.heightBaseRT=this.heightRT,this.heightRT=null):n?(this.heightRT?.dispose(),this.heightRT=null):(this.heightRT?.dispose(),this.heightRT=this.heightBaseRT,this.heightBaseRT=null),this.shownScene=`base`;for(let e of this.baseMeshes)e.visible=!0;this.sunAt=``}scenario(){return this.scenKey}dropJob(e){e.ready||e.resolve(e),e.rt.dispose(),this.jobs.delete(e.key),G.getState().report(e.key,null)}useScene(e){let t=e||!this.scenKey?`base`:`scen`;if(t!==this.shownScene){this.shownScene=t;for(let e of this.baseMeshes)e.visible=t===`base`;for(let e of this.scenMeshes)e.visible=t===`scen`;this.sunAt=``}}tick(){if(this.disposed||!this.isSettled||!this.tasks.length&&!this.order.length&&!this.solarOrder.length)return;let e=this.tasks;this.tasks=[];for(let t of e)t.run();let t=Vo;for(;t>0&&this.order.length;){let e=this.jobs.get(this.order[0]);e?(e.done<e.dirs.length&&(this.stepJob(e),t--),e.done>=e.dirs.length?(e.ready=!0,this.order.shift(),G.getState().report(e.key,1),e.resolve(e)):G.getState().report(e.key,Math.max(0,e.done)/Math.max(1,e.dirs.length))):this.order.shift()}for(t+=Ho;t>0&&this.solarOrder.length;){let e=this.solarJobs.get(this.solarOrder[0]);e?(e.done<e.steps.length&&(this.stepSolar(e),t--),e.done>=e.steps.length?(e.ready=!0,this.solarOrder.shift(),G.getState().report(e.key,1),e.resolve(e)):G.getState().report(e.key,Math.max(0,e.done)/Math.max(1,e.steps.length))):this.solarOrder.shift()}}dispose(){this.disposed=!0;for(let e of this.tasks)e.cancel();this.tasks=[];for(let e of this.jobs.values())e.ready||e.resolve(e);for(let e of this.solarJobs.values())e.ready||e.resolve(e);for(let e of this.jobs.values())e.rt.dispose(),G.getState().report(e.key,null);for(let e of this.solarJobs.values()){for(let t of[...e.rts,e.out])t.dispose();G.getState().report(e.key,null)}this.jobs.clear(),this.solarJobs.clear(),this.order=[],this.solarOrder=[],this.heightRT?.dispose(),this.heightBaseRT?.dispose();for(let e of this.scenMeshes)e.userData.own&&e.geometry.dispose();for(let e of[this.sunRT,this.canopyRT])e.dispose(),e.depthTexture?.dispose();for(let e of this.canopyScene.children)e.isInstancedMesh&&!this.fallbackTrees.includes(e)&&e.geometry.dispose();for(let e of this.heightMats)e?.dispose();this.depthMat.dispose(),this.accum.dispose(),this.accumW.dispose(),this.combineMat.dispose(),this.point.dispose(),this.sample.dispose(),this.quad.geometry.dispose()}},ns=null,rs=[];function is(e){if(ns=e,e){for(let t of rs)t(e);rs=[]}}var as=()=>ns;function os(){return ns?Promise.resolve(ns):new Promise(e=>rs.push(e))}function ss(e,t){let n=e.attributes.featureId;if(!n||!t.size)return e;let r=e.index,i=r?r.count:e.attributes.position.count,a=[],o=!1;for(let e=0;e+2<i;e+=3){let i=r?r.getX(e):e;t.has(Math.round(n.getX(i)))?o=!0:a.push(i,r?r.getX(e+1):e+1,r?r.getX(e+2):e+2)}if(!o)return e;let s=new Le;for(let[t,n]of Object.entries(e.attributes))s.setAttribute(t,n);return s.setIndex(a),s}function cs(e){let t=0;for(let n=0,r=e.length-1;n<e.length;r=n++)t+=(e[r][0]-e[n][0])*(e[r][1]+e[n][1]);return t/2}var ls=e=>Math.abs(cs(e.outer))-e.holes.reduce((e,t)=>e+Math.abs(cs(t)),0),us=e=>cs(e)<0?[...e].reverse():e;function ds(e,t=.01){let n=e.filter((n,r)=>{let i=e[(r+e.length-1)%e.length];return Math.hypot(n[0]-i[0],n[1]-i[1])>t});for(let e=0;e<2&&n.length>3;e++)n=n.filter((e,r)=>{let i=n[(r+n.length-1)%n.length],a=n[(r+1)%n.length],o=(e[0]-i[0])*(a[1]-i[1])-(e[1]-i[1])*(a[0]-i[0]);return Math.abs(o)/Math.max(1e-9,Math.hypot(a[0]-i[0],a[1]-i[1]))>t});return n}function fs(e,t){let n=us(ds(e));if(n.length<3)return[];if(t<=0)return[n];let r=[],i=[{r:n,left:t}];for(let t=0;i.length&&t<64*e.length+64;t++){let e=i.pop(),t=e.r,n=e.left;if(t.length<3||cs(t)<=.05)continue;if(n<=1e-9){r.push(t);continue}let a=t.length,o=t.map((e,n)=>{let r=t[(n+1)%a],i=Math.hypot(r[0]-e[0],r[1]-e[1])||1;return[(r[0]-e[0])/i,(r[1]-e[1])/i]}),s=t.map((e,t)=>{let n=o[(t+a-1)%a],r=o[t],i=[-n[1],n[0]],s=[-r[1],r[0]],c=n[0]*r[1]-n[1]*r[0];if(Math.abs(c)<1e-9)return s;let l=((s[0]-i[0])*r[1]-(s[1]-i[1])*r[0])/c;return[i[0]+n[0]*l,i[1]+n[1]*l]}),c=n,l=null,u=-1,d=-1;for(let e=0;e<a;e++){let n=(e+1)%a,r=(t[n][0]-t[e][0])*o[e][0]+(t[n][1]-t[e][1])*o[e][1],i=(s[n][0]-s[e][0])*o[e][0]+(s[n][1]-s[e][1])*o[e][1];if(i<-1e-12){let t=Math.max(0,-r/i);t<c-1e-12&&([c,l,u]=[t,`edge`,e])}}for(let e=0;e<a;e++){let n=o[(e+a-1)%a],r=o[e];if(!(n[0]*r[1]-n[1]*r[0]>=-1e-9))for(let n=0;n<a;n++){let r=(n+1)%a;if(n===e||r===e||n===(e+a-1)%a)continue;let i=[-o[n][1],o[n][0]],f=i[0]*t[n][0]+i[1]*t[n][1],p=i[0]*s[e][0]+i[1]*s[e][1]-1;if(p>=-1e-12)continue;let m=(f-i[0]*t[e][0]-i[1]*t[e][1])/p;if(m<0||m>=c-1e-12)continue;let h=[t[e][0]+s[e][0]*m,t[e][1]+s[e][1]*m],g=[t[n][0]+s[n][0]*m,t[n][1]+s[n][1]*m],_=[t[r][0]+s[r][0]*m,t[r][1]+s[r][1]*m],v=((h[0]-g[0])*(_[0]-g[0])+(h[1]-g[1])*(_[1]-g[1]))/Math.max(1e-12,(_[0]-g[0])**2+(_[1]-g[1])**2);v<=1e-9||v>=1-1e-9||([c,l,u,d]=[m,`split`,e,n])}}if(t=t.map((e,t)=>[e[0]+s[t][0]*c,e[1]+s[t][1]*c]),n-=c,l===`split`){let e=t[u],r=[e];for(let e=(d+1)%a;e!==u;e=(e+1)%a)r.push(t[e]);let o=[e];for(let e=(u+1)%a;e!==(d+1)%a;e=(e+1)%a)o.push(t[e]);for(let e of[r,o]){let t=ds(e,1e-6);t.length>=3&&cs(t)>.05&&i.push({r:t,left:n})}}else l===`edge`&&(t=ds(t,1e-6)),t.length>=3&&cs(t)>.05&&i.push({r:t,left:n})}return r.filter(e=>cs(e)>.5)}function ps(e,t,n){let r=n.filter(e=>e.at>0&&e.at<t&&e.inset>0).sort((e,t)=>e.at-t.at),i=[],a=e.map(e=>({outer:us(ds(e.outer)),holes:e.holes})),o=0;for(let e of r)if(e.at>o&&i.push({from:o,to:e.at,parts:a}),o=Math.max(o,e.at),a=a.flatMap(t=>fs(t.outer,e.inset)).map(e=>({outer:e,holes:[]})),!a.length)return i;return t>o&&i.push({from:o,to:t,parts:a}),i}function ms(e){let t=[];for(let n of e){let e=n.parts.reduce((e,t)=>e+ls(t),0);for(let r=n.from;r<n.to;r++)t[r]=e}return t}function hs(e,t){let n=t=>{let n=!1;for(let r=0,i=t.length-1;r<t.length;i=r++)t[r][1]>e[1]!=t[i][1]>e[1]&&e[0]<(t[i][0]-t[r][0])*(e[1]-t[r][1])/(t[i][1]-t[r][1])+t[r][0]&&(n=!n);return n};return n(t.outer)&&!t.holes.some(n)}function gs(e,t){if(hs(e,t))return 0;let n=1/0;for(let r of[t.outer,...t.holes])for(let t=0,i=r.length-1;t<r.length;i=t++){let[a,o]=r[i],[s,c]=r[t],l=s-a,u=c-o,d=Math.max(0,Math.min(1,((e[0]-a)*l+(e[1]-o)*u)/Math.max(1e-12,l*l+u*u)));n=Math.min(n,Math.hypot(e[0]-a-d*l,e[1]-o-d*u))}return n}function _s(e){let t=0,n=0,r=0;for(let i=0,a=e.length-1;i<e.length;a=i++){let o=e[a][0]*e[i][1]-e[i][0]*e[a][1];t+=o,n+=(e[a][0]+e[i][0])*o,r+=(e[a][1]+e[i][1])*o}return Math.abs(t)<1e-9?e.reduce((t,n)=>[t[0]+n[0]/e.length,t[1]+n[1]/e.length],[0,0]):[n/(3*t),r/(3*t)]}var vs=Object.assign({"../scene/camera.ts":()=>on(()=>import(`./index-Cioni8Zu.js`).then(e=>e.Vt),__vite__mapDeps([0,1,2,3,4]))}),ys=Object.assign({"../mobility/api.ts":()=>on(()=>import(`./index-Cioni8Zu.js`).then(e=>e.i),__vite__mapDeps([0,1,2,3,4]))});async function bs(e,t){let n=Object.values(e)[0];if(!n)return null;try{let e=(await n())[t];return typeof e==`function`?e:null}catch{return null}}async function xs(e,t={ifHidden:!0}){let n=await bs(vs,`flyTo`);if(!n)return!1;try{return n(e,t)===!0}catch{return!1}}function Ss(e){let t=[],n=[],r={};for(let i of e)if(i.src===`mobility`)for(let e of i.links)i.change===`close`||i.change===`plaza`?t.push(e):i.change===`bike`?n.push(e):i.change===`lanes`&&i.lanes!=null&&(r[e]=i.lanes);return{closed:t,lanes:r,bike:n}}var Cs=``;async function ws(e){let t=Ss(e),n=JSON.stringify(t),r=await bs(ys,`applyNetworkPatch`);if(!r)return`none`;if(n===Cs)return`unchanged`;Cs=n;try{return await r(t),`sent`}catch{return Cs=``,`none`}}var Ts=e=>({outer:e.outer.map(e=>[e[0],-e[2]]),holes:e.holes.map(e=>e.map(e=>[e[0],-e[2]]))}),Es=null,Ds=``;function Os(e){if(Es&&Ds===e.ref.base)return Es;Ds=e.ref.base;let t=e.ref.base;return Es=(async()=>{let n=await fetch(t+`lots.json`);if(!n.ok)throw Error(`lots.json: ${n.status}`);let r=await n.json(),i=Array.isArray(r.buildings)?r.buildings:[],a=(r.streets??[]).map(e=>({src:`city`,id:e.id,name:e.name,poly:e.poly,m2:e.m2,length_m:e.length_m??null,lanes:null})),o=await ks(e).catch(()=>null);return{buildings:i,streets:o&&o.length?o:a,streetSource:o&&o.length?`mobility`:a.length?`city`:null,generated:r.generated??null}})(),Es.catch(()=>{Es=null}),Es}async function ks(e){let[{loadMobility:t},{streetPieces:n}]=await Promise.all([on(()=>import(`./index-Cioni8Zu.js`).then(e=>e.t),__vite__mapDeps([0,1,2,3,4])),on(()=>import(`./index-Cioni8Zu.js`).then(e=>e.i),__vite__mapDeps([0,1,2,3,4]))]),r=await t(e.ref.base);if(!r)return null;let i=As(e),a=[];for(let e of n(r)){if(!e.poly||e.poly.length<3)continue;let t=e.poly.map(([e,t])=>[e,i(e,t),t]),n=0;for(let t=0,r=e.poly.length-1;t<e.poly.length;r=t++)n+=(e.poly[r][0]-e.poly[t][0])*(e.poly[r][1]+e.poly[t][1]);a.push({src:`mobility`,id:e.edge,name:e.name,poly:[{outer:t,holes:[]}],m2:Math.round(Math.abs(n/2)*10)/10,length_m:e.length,lanes:e.lanes||null})}return a}function As(e){let t=e.ref.info.size_m,n=Math.ceil(t/2)+1,r=new Float32Array(n*n),i=new Uint16Array(n*n),a=e.layers.find(e=>e.info.id===`ground`);for(let e of a?.meshes??[]){let a=e.geometry?.attributes?.position;if(a)for(let e=0;e<a.count;e++){let o=Math.floor((a.getX(e)+t/2)/2),s=Math.floor((a.getZ(e)+t/2)/2);if(o<0||s<0||o>=n||s>=n)continue;let c=s*n+o,l=a.getY(e);i[c]&&l>r[c]/i[c]+.5?(r[c]=l,i[c]=1):(!i[c]||l>r[c]/i[c]-.5)&&(r[c]+=l,i[c]++)}}let o=new Float32Array(n*n).fill(NaN);for(let e=0;e<o.length;e++)i[e]&&(o[e]=r[e]/i[e]);for(let e=0;e<8;e++){let e=0,t=o.slice();for(let r=0;r<n;r++)for(let i=0;i<n;i++){let a=r*n+i;if(!Number.isNaN(o[a]))continue;let s=0,c=0;for(let[e,t]of[[1,0],[-1,0],[0,1],[0,-1]]){let a=i+e,l=r+t;if(a<0||l<0||a>=n||l>=n)continue;let u=o[l*n+a];Number.isNaN(u)||(s+=u,c++)}c?t[a]=s/c:e++}if(o.set(t),!e)break}return(e,r)=>{let i=(e+t/2)/2,a=(r+t/2)/2,s=Math.max(0,Math.min(n-2,Math.floor(i))),c=Math.max(0,Math.min(n-2,Math.floor(a))),l=Math.min(1,Math.max(0,i-s)),u=Math.min(1,Math.max(0,a-c)),d=(e,t)=>o[t*n+e],f=(d(s,c)*(1-l)+d(s+1,c)*l)*(1-u)+(d(s,c+1)*(1-l)+d(s+1,c+1)*l)*u;return Number.isNaN(f)?0:f}}var js=.3048,Ms=e=>typeof e==`number`&&Number.isFinite(e)?e/100:null;function Ns(e,t){for(let n of e.buildings)if(n.lot&&n.lot.some(e=>hs(t,Ts(e))))return n;return null}function Ps(e,t,n){let r=e.op,i=[],a=null,o=null,s=``;if(r.lot!=null&&t)a=t.buildings[r.lot]??null,a?.lot_m2?(o=a.lot_m2,s=`DOR lot, ${a.parcels.length} parcel${a.parcels.length===1?``:`s`}`):a&&(o=a.footprint_m2,s=`the footprint (no DOR parcel found under it)`),a?.lot_in_box!=null&&a.lot_in_box<.98&&i.push(`Part of this lot is outside the model's box; the area is the whole lot.`);else if(r.ring&&t){let e=ls({outer:r.ring,holes:[]});a=Ns(t,r.ring.reduce((e,t)=>[e[0]+t[0]/r.ring.length,e[1]+t[1]/r.ring.length],[0,0])),a?.lot_m2?(o=a.lot_m2,s=`the DOR lot under the outline's middle`,e>a.lot_m2*1.02&&i.push(`The outline is bigger than the lot under it; it may cross into other lots or the street.`)):(o=e,s=`the drawn outline (no DOR lot under it)`)}let c=a?.zoning??null,l=c&&n?n[c]??null:null,u=l?.limits??{},d=Ms(u.max_far_pct),f=Ms(u.max_far_pct_far_map),p=e.plates.reduce((e,t)=>e+(t??0),0),m=typeof u.max_height_ft==`number`?u.max_height_ft:null;return a&&a.zoning_2&&i.push(`The lot also touches ${a.zoning_2}; the larger share (${a.zoning}) is used.`),l&&d==null&&!m&&i.push(typeof u.dimensions==`string`?`No FAR limit in this district's base rules: ${u.dimensions}`:`No FAR limit stated for this district in the data.`),e.plates.length<r.floors&&i.push(`A setback is too deep for this outline: ${e.plates.length} of ${r.floors} floors fit.`),{lot:a,lotM2:o,lotWords:s,district:c,rule:l,farLimit:d,farMapLimit:f,far:o?p/o:null,gfa:p,plates:e.plates,floorsBuilt:e.plates.length,height:e.height,maxHeight:m==null?null:m*js,footprintM2:e.plates[0]??0,notes:i}}var Fs=`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,Is=`
uniform sampler2D uBase;
uniform sampler2D uCur;
uniform sampler2D uHB;
uniform sampler2D uHC;
uniform float uStepB;
uniform float uStepC;
varying vec2 vUv;
void main() {
  vec4 hb = texture2D(uHB, vUv);
  vec4 hc = texture2D(uHC, vUv);
  if (hc.a < 0.5) { gl_FragColor = vec4(0.0); return; }
  float changed = (hb.a < 0.5 || abs(hb.r - hc.r) > 1.5 || abs(hb.a - hc.a) > 0.5) ? 1.0 : 0.0;
  float d = texture2D(uBase, vUv).r * uStepB - texture2D(uCur, vUv).r * uStepC;
  gl_FragColor = vec4(changed > 0.5 ? 0.0 : d, changed, 0.0, 1.0);
}`,Ls=null,Rs=0;async function zs(e){let t=as(),n=K.getState().set;if(!t)return n({shadow:{status:`error`,message:`The shadow engine is not ready yet.`}});let r=t.scenario();if(!r)return n({shadow:{status:`error`,message:`Nothing in the scenario changes the shadows (take down or put up a building first).`}});let{date:i,trees:a}=Vt.getState(),o=++Rs,s=K.getState().rev,c=t.hours(i,a,!1,!0),l=t.hours(i,a,!1,!1);if(!c||!l)return n({shadow:{status:`error`,message:`No sun on that day at this place.`}});n({shadow:{status:`running`,date:i,progress:0}});let u=()=>{if(o!==Rs||K.getState().shadow.status!==`running`)return;let e=c.dirs.length+l.dirs.length,t=(Math.max(0,c.done)+Math.max(0,l.done))/Math.max(1,e);n({shadow:{status:`running`,date:i,progress:t}}),t<1&&requestAnimationFrame(u)};if(requestAnimationFrame(u),await Promise.all([c.promise,l.promise]),o!==Rs)return;if(t.scenario()!==r||!c.ready||!l.ready||K.getState().rev!==s)return n({shadow:{status:`idle`}});Ls??=new je(zo,zo,{type:h,format:se,minFilter:M,magFilter:M,depthBuffer:!1});let d=new le({vertexShader:Fs,fragmentShader:Is,uniforms:{uBase:{value:c.rt.texture},uCur:{value:l.rt.texture},uHB:{value:t.height(!0).texture},uHC:{value:t.height(!1).texture},uStepB:{value:c.stepHours},uStepC:{value:l.stepHours}},depthTest:!1,depthWrite:!1}),f=new Le;f.setAttribute(`position`,new B([-1,-1,0,3,-1,0,-1,3,0],3)),f.setAttribute(`uv`,new B([0,0,2,0,0,2],2));let p=new R(f,d);p.frustumCulled=!1;let m=new de;m.add(p);let g=new A(-1,1,1,-1,0,1),_=e.getRenderTarget(),v=new k;e.getClearColor(v);let y=e.getClearAlpha(),b=[e.shadowMap.autoUpdate,e.shadowMap.needsUpdate];e.shadowMap.autoUpdate=e.shadowMap.needsUpdate=!1,e.setRenderTarget(Ls),e.setClearColor(0,0),e.clear(!0,!1,!1),e.render(m,g),e.setRenderTarget(_),e.setClearColor(v,y),[e.shadowMap.autoUpdate,e.shadowMap.needsUpdate]=b,d.dispose(),f.dispose();let x=new Float32Array(zo*zo*4);if(await e.readRenderTargetPixelsAsync(Ls,0,0,zo,zo,x),o!==Rs)return;let S=(t.size/zo)**2,C=0,w=0,T=0,E=0;for(let e=0;e<x.length;e+=4){if(x[e+1]>.5){T++;continue}let t=x[e];t>1?C++:t<-1&&w++,t>0&&(E+=t)}n({shadow:{status:`done`,date:i,trees:a,lostM2:C*S,gainedM2:w*S,lostHours:E*S,cellM2:S,changedM2:T*S,rev:s},showDiff:!0})}function Bs(){Rs++}var Vs=`
varying vec3 vModelPos;
`,Hs=`
uniform sampler2D uDiff;
uniform sampler2D uHeight;
uniform float uSize;
uniform float uTexel;
varying vec3 vModelPos;
`,Us=`
#include <color_fragment>
{
  vec3 fn = normalize(cross(dFdx(vModelPos), dFdy(vModelPos)));
  if (fn.y < 0.55) discard;
  vec2 uv = vec2(vModelPos.x / uSize + 0.5, 0.5 - vModelPos.z / uSize);
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) discard;
  vec4 h = texture2D(uHeight, uv);
  if (h.a < 0.5 || abs(h.r - vModelPos.y) > 1.2) discard;
  vec4 d = texture2D(uDiff, uv);
  if (d.g > 0.5 || abs(d.r) < 0.25) discard;
  float t = clamp(abs(d.r) / 4.0, 0.0, 1.0);
  vec3 lost = mix(vec3(0.80, 0.74, 0.98), vec3(0.30, 0.11, 0.58), t);
  vec3 gained = mix(vec3(0.99, 0.90, 0.62), vec3(0.85, 0.47, 0.04), t);
  diffuseColor.rgb = d.r > 0.0 ? lost : gained;
  diffuseColor.a = 0.55 + 0.35 * t;
}`,Ws=class{meshes=[];uniforms={uDiff:{value:null},uHeight:{value:null},uSize:{value:1},uTexel:{value:1/zo}};mat;constructor(e,t){this.uniforms.uSize.value=t,this.mat=new c({color:`#ffffff`,transparent:!0,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-3,polygonOffsetUnits:-6,toneMapped:!1});let n=this.uniforms;this.mat.onBeforeCompile=e=>{Object.assign(e.uniforms,n),e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>\n${Vs}`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
vModelPos = transformed;`),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>\n${Hs}`).replace(`#include <color_fragment>`,Us)},this.mat.customProgramCacheKey=()=>`edit-shadow-diff`;for(let{group:t,meshes:n}of e)for(let e of n){if(!e.isMesh||e.isInstancedMesh||!e.geometry?.attributes.position)continue;let n=new R(e.geometry,this.mat);n.name=`edit-shadow-diff`,n.frustumCulled=!1,n.matrixAutoUpdate=!1,n.renderOrder=4,n.visible=!1,t.add(n),this.meshes.push(n)}}show(e){for(let t of this.meshes)t.visible!==e&&(t.visible=e)}dispose(){for(let e of this.meshes)e.removeFromParent();this.mat.dispose()}},Gs=`#7c3aed`,Ks=`
varying vec3 vEditPos;
`,qs=`
uniform vec3 uHatch;
uniform float uHatchA;
uniform float uBase;
uniform float uF2F;
uniform float uLineA;
varying vec3 vEditPos;
`,Js=`
{
  vec3 fn = normalize(cross(dFdx(vEditPos), dFdy(vEditPos)));
  float wall = 1.0 - smoothstep(0.35, 0.65, abs(fn.y));
  // the proposal hatch: thin diagonal stripes every 2.4 m, the same on walls and roofs
  float h = (vEditPos.x + vEditPos.z + vEditPos.y) / 2.4;
  float hw = fwidth(h);
  float hd = abs(fract(h) - 0.5);
  float hatch = smoothstep(0.40 - hw, 0.40 + hw, hd);
  diffuseColor.rgb = mix(diffuseColor.rgb, uHatch, hatch * uHatchA);
  // floor lines on the walls
  if (uF2F > 0.0) {
    float fy = (vEditPos.y - uBase) / uF2F;
    float fw = fwidth(fy);
    float fd = abs(fract(fy + 0.5) - 0.5);
    float line = (1.0 - smoothstep(fw * 0.6, fw * 1.6, fd)) * wall * step(0.5, fy);
    diffuseColor.rgb = mix(diffuseColor.rgb, uHatch * 0.75, line * uLineA);
  }
}`;function Ys(e={}){let t={uHatch:{value:new k(Gs)},uHatchA:{value:e.hatchA??.42},uBase:{value:e.base??0},uF2F:{value:e.f2f??0},uLineA:{value:e.lineA??.55}},n=new f({color:e.color??`#efe9df`,roughness:.88,metalness:0,transparent:(e.opacity??1)<1,opacity:e.opacity??1,side:0,...e.offset?{polygonOffset:!0,polygonOffsetFactor:-2,polygonOffsetUnits:-4,depthWrite:(e.opacity??1)>=1}:{}});return n.userData.u=t,n.onBeforeCompile=e=>{Object.assign(e.uniforms,t),e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>\n${Ks}`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
vEditPos = transformed;`),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>\n${qs}`).replace(`#include <color_fragment>`,`#include <color_fragment>\n${Js}`)},n.customProgramCacheKey=()=>`edit-proposal`,n}function Xs(e,t,r){let i=e.outer.map(([e,t])=>new V(e,t)),a=e.holes.map(e=>e.map(([e,t])=>new V(e,t))),o=[...e.outer.map((e,t)=>[e,0,t]),...e.holes.flatMap((e,t)=>e.map((e,n)=>[e,t+1,n]))],s=n.triangulateShape(i,a);for(let e of s){let[n,i,a]=e.map(e=>o[e]);(i[0][0]-n[0][0])*(a[0][1]-n[0][1])-(i[0][1]-n[0][1])*(a[0][0]-n[0][0])<0&&([i,a]=[a,i]);for(let e of[n,i,a])r.push(e[0][0],t(e[0],e[1],e[2]),-e[0][1])}}function Zs(e,t,n,r){let i=e.length;for(let a=0;a<i;a++){let o=e[a],s=e[(a+1)%i],c=[o[0],t,-o[1]],l=[s[0],t,-s[1]],u=[o[0],n,-o[1]],d=[s[0],n,-s[1]];r.push(...c,...l,...u,...l,...d,...u)}}function Qs(e){let t=new Le;return t.setAttribute(`position`,new B(e,3)),t.computeVertexNormals(),t.computeBoundingBox(),t.computeBoundingSphere(),t}function $s(e,t,n){let r=ps(t,e.floors,e.setbacks),i=[];for(let t of r){let r=n+t.from*e.f2f-(t.from===0?.6:0),a=n+t.to*e.f2f;for(let e of t.parts){Zs(e.outer,r,a,i);for(let t of e.holes)Zs(t,r,a,i);Xs(e,()=>a,i)}}let a=ms(r),o=(r.length?r[r.length-1].to:0)*e.f2f,s=[...t].sort((e,t)=>Math.abs(ec(t.outer))-Math.abs(ec(e.outer)))[0],c=_s(((r.length?r[r.length-1].parts[0]:s)??s).outer);return{op:e,parts:t,baseY:n,tiers:r,plates:a,height:o,top:[c[0],n+o+2,-c[1]],geometry:Qs(i)}}var ec=e=>{let t=0;for(let n=0,r=e.length-1;n<e.length;r=n++)t+=(e[r][0]-e[n][0])*(e[r][1]+e[n][1]);return t/2};function tc(e,t=.06){let n=[];for(let r of e){let e=Ts(r),i=[r.outer.map(e=>e[1]),...r.holes.map(e=>e.map(e=>e[1]))];Xs(e,(e,n,r)=>i[n][r]+t,n)}return Qs(n)}function nc(e){let t=e.map(Ts).filter(e=>Math.abs(ec(e.outer))>1),n=e.flatMap(e=>e.outer.map(e=>e[1]));return{parts:t,baseY:n.length?Math.min(...n):0}}function rc(e,t){let n=[...e].sort((e,t)=>Math.abs(ec(Ts(t).outer))-Math.abs(ec(Ts(e).outer)))[0];if(!n)return[0,0,0];let r=_s(Ts(n).outer),i=Math.max(...n.outer.map(e=>e[1]));return[r[0],i+t,-r[1]]}var $=at(),ic=1,ac=.6,oc=.3;function sc({model:e,size:t}){let n=W(e=>e.tool),r=K(e=>e.ops),i=K(e=>e.view),a=K(e=>e.lots),o=r.length,{gl:s}=me();(0,Y.useEffect)(()=>(K.getState().set({model:e,lots:null,lotsStatus:`idle`,runShadow:()=>void zs(s)}),()=>{K.getState().model===e&&K.getState().set({model:null,runShadow:null})}),[e,s]),(0,Y.useEffect)(()=>{let t=cn();if(!t)return;let n=!0;return pt(t,e.buildings.length).then(e=>{n&&e.length&&Pt(e)}),()=>{n=!1}},[e]),(0,Y.useEffect)(()=>{if(n!==`edit`&&!o)return;let t=K.getState();t.lotsStatus!==`loading`&&t.lotsStatus!==`ready`&&(t.set({lotsStatus:`loading`}),Os(e).then(e=>K.getState().set({lots:e,lotsStatus:`ready`}),()=>K.getState().set({lotsStatus:`error`})))},[n,o,e]),(0,Y.useEffect)(()=>{let e=0,t=K.subscribe((t,n)=>{t.ops!==n.ops&&(clearTimeout(e),e=window.setTimeout(()=>void Ot(K.getState().ops),400),Bs())});return()=>{t(),clearTimeout(e)}},[]),(0,Y.useEffect)(()=>{let e=e=>{let t=e.target;return!!t&&(t.tagName===`INPUT`||t.tagName===`TEXTAREA`||t.tagName===`SELECT`||t.isContentEditable)},t=t=>{let r=W.getState(),i=K.getState();if(e(t))return;let a=t.metaKey||t.ctrlKey;r.tool===`edit`&&a&&t.key.toLowerCase()===`z`?(t.preventDefault(),t.shiftKey?bt():wt()):r.tool===`edit`&&a&&t.key.toLowerCase()===`y`?(t.preventDefault(),bt()):(t.key===`b`||t.key===`B`)&&!a&&!t.repeat&&i.ops.length?(i.set({view:`before`}),n=!0):r.tool===`edit`&&(t.key===`Escape`&&i.mode!==`select`&&i.set({mode:`select`,draft:[],selStreet:null}),t.key===`Backspace`&&i.mode===`draw`&&i.draft.length&&(t.preventDefault(),i.set({draft:i.draft.slice(0,-1)})),t.key===`Enter`&&i.mode===`draw`&&(t.preventDefault(),At()))},n=!1,r=e=>{(e.key===`b`||e.key===`B`)&&n&&(n=!1,K.getState().set({view:`after`}))},i=()=>{n&&(n=!1,K.getState().set({view:`after`}))};return window.addEventListener(`keydown`,t),window.addEventListener(`keyup`,r),window.addEventListener(`blur`,i),()=>{window.removeEventListener(`keydown`,t),window.removeEventListener(`keyup`,r),window.removeEventListener(`blur`,i)}},[]),(0,Y.useEffect)(()=>W.subscribe((e,t)=>{if(!e.probe||e.probe===t.probe||e.tool!==`edit`)return;let n=K.getState();if(n.mode===`draw`)n.set({draft:[...n.draft,e.probe]}),e.set({probe:null});else if(n.mode===`street`){let t=cc(n.lots?.streets??[],[e.probe.x,-e.probe.z]);n.set({selStreet:t?{src:t.src,id:t.id}:null}),e.set({probe:null})}}),[]),(0,Y.useEffect)(()=>{n!==`edit`&&K.getState().set({mode:`select`,draft:[],selStreet:null})},[n]),(0,Y.useEffect)(()=>{let e=s.domElement.closest(`.stage`)??s.domElement.parentElement?.parentElement??s.domElement.parentElement;if(!e)return;let t=document.createElement(`div`);t.className=`edit-layer-dom`,e.appendChild(t);let n=(0,Mo.createRoot)(t);return n.render((0,$.jsx)(Kt,{})),()=>{n.unmount(),t.remove()}},[s]);let c=e.layers.find(e=>e.kind===`feature`);return c?Ve((0,$.jsx)(lc,{model:e,size:t,lots:a,ops:r,view:i}),c.group):null}function cc(e,t){let n=null,r=12;for(let i of e)for(let e of i.poly){let a=gs(t,Ts(e));if(a<r&&(r=a,n=i),a===0)return i}return n}function lc({model:e,size:t,lots:n,ops:r,view:i}){let a=(0,Y.useMemo)(()=>It(r),[r]),o=i===`after`,s=(0,Y.useRef)(null),[c,l]=(0,Y.useState)(!1),u=K(e=>e.mode),d=K(e=>e.draft),f=K(e=>e.selStreet),p=K(e=>e.selBuild),m=W(e=>e.tool),h=(0,Y.useMemo)(()=>As(e),[e]),g=(0,Y.useMemo)(()=>new Float32Array(e.buildings.length),[e]),_=(0,Y.useRef)(new Map),v=(0,Y.useRef)(null),y=(0,Y.useRef)(!1);(0,Y.useEffect)(()=>{let t=o?a.gone:new Set,r=performance.now()/1e3,i=Ln,s=y.current!==!o;y.current=!o;let c=new Set([...t]);for(let e=0;e<g.length;e++)g[e]>0&&c.add(e);for(let e of _.current.keys())c.add(e);for(let a of c){let o=+!!t.has(a),c=_.current.get(a);if((c?c.to:g[a])===o)continue;let l=i?0:s?oc:o===1?ic:ac;if(_.current.set(a,{from:g[a],to:o,t0:r,dur:l}),hn(2),o===1&&!s&&!i&&n){let t=n.buildings[a];t&&v.current?.burst(rc(t.footprint,0),Math.max(6,e.buildings[a]?.height_m??10),Math.sqrt(t.footprint_m2))}}},[a,o,g,n,e]),(0,Y.useEffect)(()=>()=>{for(let t=0;t<g.length;t++)g[t]>0&&Po(e,t,{gone:0});g.fill(0)},[e,g]);let b=(0,Y.useMemo)(()=>{if(!n)return[];let e=[];for(let t of a.builds)if(t.lot!=null){let r=n.buildings[t.lot],i=r?t.base===`footprint`||!r.lot?r.footprint:r.lot:null;if(!i?.length)continue;let{parts:a,baseY:o}=nc(i);e.push($s(t,a,o))}else if(t.ring&&t.ring.length>=3){let n=Math.min(...t.ring.map(([e,t])=>h(e,-t)));e.push($s(t,[{outer:t.ring,holes:[]}],n))}return e},[a,n,h]);(0,Y.useEffect)(()=>()=>b.forEach(e=>e.geometry.dispose()),[b]);let[x,S]=(0,Y.useState)(null);(0,Y.useEffect)(()=>{if(!b.length||x)return;let e=!0;return On().then(t=>e&&S(t?.zoning_rules??{})),()=>{e=!1}},[b.length,x]),(0,Y.useEffect)(()=>{let e={};for(let t of b)e[t.op.id]=Ps(t,n,x);K.getState().set({numbers:e})},[b,n,x]);let C=(0,Y.useMemo)(()=>b.map(e=>Ys({base:e.baseY,f2f:e.op.f2f,hatchA:e.op.id===p?.6:.42})),[b,p]);(0,Y.useEffect)(()=>()=>C.forEach(e=>e.dispose()),[C]),(0,Y.useEffect)(()=>{mu()},[b,o]);let w=(0,Y.useRef)(null);(0,Y.useEffect)(()=>{let e=b.find(e=>e.op.id===p);e&&w.current!==p&&(w.current=p,e.geometry.computeBoundingBox(),xs(e.geometry.boundingBox.clone(),{ifHidden:!0}))},[p,b]);let T=(0,Y.useMemo)(()=>{if(!n||!o)return[];let e=new Set(a.builds.map(e=>e.lot));return[...a.gone].map(e=>n.buildings[e]).filter(e=>e?.footprint?.length).map(t=>({i:t.i,geometry:tc(t.footprint,.07),at:rc(t.footprint,1.5),tag:!e.has(t.i)}))},[a,n,o]);(0,Y.useEffect)(()=>()=>T.forEach(e=>e.geometry.dispose()),[T]);let E=(0,Y.useMemo)(()=>Ys({color:`#ddd6ca`,hatchA:.28,offset:!0}),[]);(0,Y.useEffect)(()=>()=>E.dispose(),[E]);let D=(0,Y.useMemo)(()=>{if(!n||!o)return[];let e=new Map(n.streets.map(e=>[`${e.src}:${e.id}`,e]));return a.streets.map(t=>({op:t,st:e.get(`${t.src}:${t.links[0]}`)})).filter(e=>!!e.st).map(({op:e,st:t})=>({key:`${e.src}:${t.id}`,op:e,geometry:tc(t.poly,.12),at:rc(t.poly,1.5)}))},[a,n,o]);(0,Y.useEffect)(()=>()=>D.forEach(e=>e.geometry.dispose()),[D]);let O=(0,Y.useMemo)(()=>({close:Ys({color:`#c9c4bd`,hatchA:.5,offset:!0}),plaza:Ys({color:`#eadcc6`,hatchA:.35,offset:!0}),bike:Ys({color:`#86efac`,hatchA:.35,offset:!0}),lanes:Ys({color:`#ddd6fe`,hatchA:.45,offset:!0}),pick:Ys({color:`#c4b5fd`,hatchA:.6,offset:!0,opacity:.7})}),[]);(0,Y.useEffect)(()=>()=>Object.values(O).forEach(e=>e.dispose()),[O]);let k=(0,Y.useMemo)(()=>{if(!n||!f||m!==`edit`)return null;let e=n.streets.find(e=>e.src===f.src&&e.id===f.id);return e?{st:e,geometry:tc(e.poly,.16)}:null},[n,f,m]);(0,Y.useEffect)(()=>()=>k?.geometry.dispose(),[k]),(0,Y.useEffect)(()=>{ws(o?a.streets:[]).then(e=>K.getState().set({traffic:e}))},[a,o]);let A=(0,Y.useMemo)(()=>b.map(e=>new R(e.geometry)),[b]);(0,Y.useEffect)(()=>{let e=o?[...a.gone]:[],t=o?A:[],n=!0,r=()=>as()?.setScenario({gone:e,extras:t});return as()?r():os().then(()=>n&&r()),()=>{n=!1}},[a,A,o]),(0,Y.useEffect)(()=>()=>as()?.setScenario({gone:[],extras:[]}),[e]);let j=(0,Y.useMemo)(()=>{let n=e.layers.find(e=>e.info.id===`ground`),r=e.layers.find(e=>e.kind===`feature`),i=[];return n&&i.push({group:n.group,meshes:n.meshes}),r&&i.push({group:r.group,meshes:e.features}),new Ws(i,t)},[e,t]);(0,Y.useEffect)(()=>()=>j.dispose(),[j]),Ae(()=>{let t=performance.now()/1e3;for(let[n,r]of _.current){let i=r.dur>0?Math.min(1,(t-r.t0)/r.dur):1,a=r.to>r.from?i*i*i:1-(1-i)*(1-i),o=i>=1?r.to:r.from+(r.to-r.from)*a;g[n]=o,Po(e,n,{gone:o}),i>=1&&_.current.delete(n)}let n=W.getState(),r=e.layers.findIndex(e=>e.kind===`feature`),i=n.explode<.01&&n.modelIn>.999&&n.mode===`model`&&n.modelVisible[r]!==!1;s.current&&(s.current.visible=i),i!==c&&l(i);let a=K.getState(),o=as(),u=i&&a.showDiff&&a.view===`after`&&a.shadow.status===`done`&&a.shadow.rev===a.rev&&!!Ls&&!!o&&!!o.scenario();u&&(j.uniforms.uDiff.value=Ls.texture,j.uniforms.uHeight.value=o.height(!1).texture),j.show(u)});let M=(0,Y.useMemo)(()=>d.map(e=>new H(e.x,e.y+.3,e.z)),[d]);return(0,$.jsxs)(`group`,{ref:s,name:`edit`,children:[T.map(e=>(0,$.jsx)(`mesh`,{geometry:e.geometry,material:E,receiveShadow:!0,renderOrder:2},`p${e.i}`)),D.map(e=>(0,$.jsx)(`mesh`,{geometry:e.geometry,material:O[e.op.change],receiveShadow:!0,renderOrder:2},e.key)),k&&u===`street`&&(0,$.jsx)(`mesh`,{geometry:k.geometry,material:O.pick,renderOrder:3}),o&&b.map((e,t)=>(0,$.jsx)(`mesh`,{geometry:e.geometry,material:C[t],castShadow:!0,receiveShadow:!0,onUpdate:t=>t.userData.proposal=e.op.id},e.op.id)),m===`edit`&&u===`draw`&&M.length>0&&(0,$.jsxs)($.Fragment,{children:[M.length>1&&(0,$.jsx)(Ne,{points:M.length>2?[...M,M[0]]:M,color:`#7c3aed`,lineWidth:2}),M.map((e,t)=>(0,$.jsxs)(`mesh`,{position:e,children:[(0,$.jsx)(`sphereGeometry`,{args:[1.1,12,8]}),(0,$.jsx)(`meshBasicMaterial`,{color:`#7c3aed`})]},t))]}),(0,$.jsx)(fc,{ref:v}),c&&o&&(0,$.jsxs)($.Fragment,{children:[b.map(e=>(0,$.jsx)(_e,{position:e.top,center:!0,zIndexRange:[14,0],style:{pointerEvents:`none`},children:(0,$.jsxs)(`span`,{className:`edit-tag`,children:[`Proposal · `,e.plates.length,` floors`]})},`t${e.op.id}`)),T.filter(e=>e.tag).map(e=>(0,$.jsx)(_e,{position:e.at,center:!0,zIndexRange:[13,0],style:{pointerEvents:`none`},children:(0,$.jsx)(`span`,{className:`edit-tag edit-tag-soft`,children:`Taken down · proposal`})},`tp${e.i}`)),D.map(e=>(0,$.jsx)(_e,{position:e.at,center:!0,zIndexRange:[13,0],style:{pointerEvents:`none`},children:(0,$.jsxs)(`span`,{className:`edit-tag edit-tag-soft`,children:[`Proposal · `,uc[e.op.change],e.op.change===`lanes`?` ${e.op.lanes}`:``]})},`ts${e.key}`))]})]})}var uc={close:`closed to traffic`,plaza:`plaza`,bike:`bike lane`,lanes:`lanes each way:`},dc=36,fc=(0,Y.forwardRef)(function(e,t){let n=(0,Y.useRef)(null),r=(0,Y.useRef)([]),i=(0,Y.useMemo)(()=>new ce(1,1),[]),a=(0,Y.useMemo)(()=>new U,[]),o=(0,Y.useMemo)(()=>new v,[]),s=(0,Y.useMemo)(()=>new H,[]),l=(0,Y.useMemo)(()=>new H,[]);return(0,Y.useImperativeHandle)(t,()=>({burst:(e,t,a)=>{let o=n.current;if(!o)return;let s=new c({color:`#d9d1c4`,transparent:!0,opacity:.7,depthWrite:!1}),l=new nt(i,s,dc);l.frustumCulled=!1;let u=new Float32Array(144);for(let e=0;e<u.length;e++)u[e]=Math.random();o.add(l),r.current.push({mesh:l,mat:s,t0:performance.now()/1e3,seeds:u,at:new H(...e),h:t,w:Math.min(60,Math.max(6,a))})}})),Ae(()=>{let e=performance.now()/1e3;r.current.length&&hn(2),r.current=r.current.filter(t=>{let n=(e-t.t0)/1.8;if(n>=1)return t.mesh.removeFromParent(),t.mat.dispose(),!1;for(let e=0;e<dc;e++){let r=t.seeds[e*4],i=t.seeds[e*4+1],c=t.seeds[e*4+2],u=t.seeds[e*4+3],d=r*Math.PI*2,f=(.3+.7*i)*t.w*.5*(.4+n);s.set(t.at.x+Math.cos(d)*f,t.at.y+1+c*Math.min(t.h,30)*.35*Math.sqrt(n),t.at.z+Math.sin(d)*f);let p=(1.5+3.5*u)*(.4+1.2*n)*Math.min(1.6,t.w/18);a.compose(s,o,l.set(p,p*.8,p)),t.mesh.setMatrixAt(e,a)}return t.mesh.instanceMatrix.needsUpdate=!0,t.mat.opacity=.7*(1-n)*Math.min(1,n*6),!0})}),(0,Y.useEffect)(()=>()=>i.dispose(),[i]),(0,$.jsx)(`group`,{ref:n,name:`edit-dust`})}),pc={dir:new H(0,1,0),intensity:0,night:0},mc=``;function hc(e){let t=Math.min(1,Math.max(0,(e+.5)/8.5));return t*t*(3-2*t)}function gc(e){let t=Math.min(1,Math.max(0,(2-e)/8));return t*t*(3-2*t)}function _c(){let e=W.getState();if(e.tool!==`sun`||e.mode!==`model`)return null;let t=Vt.getState();if(!t.geo)return null;let n=`${t.date}|${t.minutes}`;if(n!==mc){mc=n;let e=Ft(t.date,t.minutes,t.geo);pc.dir.set(...Tt(e,t.geo)),pc.intensity=hc(e.el),pc.night=gc(e.el)}return pc}var vc=e=>(e>=100?Math.round(e/10)*10:Math.round(e)).toLocaleString(`en-US`);function yc(e,t=`canopy`){let n=e===!0?`leaf`:e===!1?`off`:e;if(n===`off`||t===`none`)return`trees not counted`;let r=t===`canopy`?`measured tree canopy`:`trees as crowns`;return n===`leaf`?`${r} in leaf`:`${r} bare (winter: ${Math.round(rn*100)}% of the sun through, modelled)`}var bc=e=>`${e.toFixed(1)} m (${Math.round(e*3.28084)} ft)`;async function xc(e,t){let n=Vt.getState(),r=n.geo;if(!r)return null;let i=await os();await i.settled;let{date:a,minutes:o,trees:s}=n,c=xt(a,r),l=Ft(a,o,r),u=new H(...Tt(l,r)),d=Mn(a),f=await i.topAt(t.x,t.z),p=new H(f.nx,Math.sqrt(Math.max(0,1-f.nx*f.nx-f.nz*f.nz)),f.nz),[m,h,g,_,v]=await Promise.all([l.el>0?i.litAt(t,p,u,s):Promise.resolve(-1),i.hoursAt(a,s,t.x,t.z),i.hoursAt(d.winter,s,t.x,t.z),i.hoursAt(d.summer,s,t.x,t.z),i.solarAt(s,t.x,t.z)]),y=i.canopy?qa(i.canopy,t.x,t.z):null,b=i.solarData,x=v?v.months.map((e,t)=>({i:t,v:e.total})).sort((e,t)=>t.v-e.v):[],S=m<0?`Sun below the horizon`:m>.75?`In direct sun`:m>.25?`Partly shaded`:`In shadow`,C=e=>e?`${ln(e.hours,15)} of sun`:`–`,w=e.ref.info.ground_min_m+t.y;return{title:`Sun and shadow`,rows:[{label:Nt(o),value:S,note:dn(a),modelled:!0},{label:dn(a,!1),value:C(h),note:`of ${ln(c.length,5)} of daylight`,modelled:!0},...a===d.winter?[]:[{label:`Dec 21`,value:C(g),note:`shortest day`,modelled:!0}],...a===d.summer?[]:[{label:`Jun 21`,value:C(_),note:`longest day`,modelled:!0}],...v&&b?[{label:`Sunlight a year`,value:`${vc(v.year)} kWh/m²`,note:`${Math.round(v.year/b.annual_kwh.ghi*100)}% of open flat ground (${vc(b.annual_kwh.ghi)}); typical-year weather, ${yc(s)}`,modelled:!0},{label:`By month`,value:`${Ro[x[0].i]} ${vc(x[0].v)}, ${Ro[x[11].i]} ${vc(x[11].v)}`,note:`kWh/m², most and least; sky view ${Math.round(v.svf*100)}%`,modelled:!0}]:[],...y&&y.top>0?[{label:`Tree canopy`,value:`crown ${y.base.toFixed(0)}–${y.top.toFixed(0)} m up`,note:`over this spot: 2024 lidar, canopy from 2018 land cover and 2022 NAIP`}]:[],{label:`Sunrise`,value:`${Nt(c.sunrise)}, sets ${Nt(c.sunset)}`,note:`Eastern time`},{label:`Ground`,value:bc(w),note:`above sea level (NAVD88), 2024 lidar`}],source:`Modelled: 2024 lidar buildings and terrain, ${yc(s,i.treeSource())}; clear sky; NOAA sun position. Method: sunlight hours (approved 2026-12-13).`+(v&&b?` Sunlight energy: ${b.source.dataset}, typical year; method: solar irradiance (not yet approved).`:``)}}function Sc(e){let t=[],n=[],r=[],i=[],a=[],o=[[[1,0,0],[0,0,-1],[0,1,0]],[[-1,0,0],[0,0,1],[0,1,0]],[[0,1,0],[1,0,0],[0,0,-1]],[[0,-1,0],[1,0,0],[0,0,1]],[[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[-1,0,0],[0,1,0]]];for(let s of e)for(let[e,c,l]of o){let o=t.length/3;for(let[a,o]of[[-1,-1],[1,-1],[1,1],[-1,1]]){for(let n=0;n<3;n++)t.push(s.c[n]+s.s[n]/2*(e[n]+a*c[n]+o*l[n]));n.push(...e),r.push(s.part),i.push(s.limb??0)}a.push(o,o+1,o+2,o,o+2,o+3)}let s=new Le;return s.setAttribute(`position`,new B(t,3)),s.setAttribute(`normal`,new B(n,3)),s.setAttribute(`aPart`,new B(r,1)),s.setAttribute(`aLimb`,new B(i,1)),s.setIndex(a),s}function Cc(e){return Sc(e?[{c:[0,.62,0],s:[1.8,.66,4.5],part:0},{c:[0,1.2,-.25],s:[1.6,.52,2.4],part:1},{c:[0,1.46,-.25],s:[1.5,.02,2.2],part:0},{c:[.62,.72,2.26],s:[.38,.16,.02],part:2},{c:[-.62,.72,2.26],s:[.38,.16,.02],part:2},{c:[.66,.78,-2.26],s:[.36,.14,.02],part:3},{c:[-.66,.78,-2.26],s:[.36,.14,.02],part:3},{c:[.86,.32,1.45],s:[.16,.64,.64],part:4},{c:[-.86,.32,1.45],s:[.16,.64,.64],part:4},{c:[.86,.32,-1.45],s:[.16,.64,.64],part:4},{c:[-.86,.32,-1.45],s:[.16,.64,.64],part:4}]:[{c:[0,.75,0],s:[1.8,1.1,4.5],part:0},{c:[0,.75,2.26],s:[1.4,.18,.02],part:2},{c:[0,.75,-2.26],s:[1.4,.18,.02],part:3}])}function wc(){return Sc([{c:[0,1,0],s:[2.55,1.3,12],part:0},{c:[0,2.05,.1],s:[2.56,.8,11.4],part:1},{c:[0,2.85,0],s:[2.5,.5,11.9],part:0},{c:[.85,.75,6.01],s:[.4,.2,.02],part:2},{c:[-.85,.75,6.01],s:[.4,.2,.02],part:2},{c:[.95,.9,-6.01],s:[.3,.3,.02],part:3},{c:[-.95,.9,-6.01],s:[.3,.3,.02],part:3},{c:[1.2,.48,3.8],s:[.2,.96,.96],part:4},{c:[-1.2,.48,3.8],s:[.2,.96,.96],part:4},{c:[1.2,.48,-3.2],s:[.2,.96,.96],part:4},{c:[-1.2,.48,-3.2],s:[.2,.96,.96],part:4}])}function Tc(){return Sc([{c:[0,1.17,0],s:[.42,.62,.24],part:0},{c:[0,1.6,0],s:[.2,.24,.22],part:2},{c:[.11,.43,0],s:[.15,.86,.17],part:1,limb:1},{c:[-.11,.43,0],s:[.15,.86,.17],part:1,limb:-1},{c:[.27,1.12,0],s:[.1,.6,.12],part:0,limb:2},{c:[-.27,1.12,0],s:[.1,.6,.12],part:0,limb:-2}])}function Ec(){return Sc([{c:[0,.34,.6],s:[.05,.66,.66],part:4},{c:[0,.34,-.6],s:[.05,.66,.66],part:4},{c:[0,.68,0],s:[.06,.06,1.1],part:0},{c:[0,.82,.48],s:[.5,.05,.06],part:0},{c:[0,1.25,-.1],s:[.38,.6,.24],part:1},{c:[0,1.66,.02],s:[.2,.24,.22],part:3},{c:[.12,.6,-.05],s:[.13,.5,.15],part:2,limb:1},{c:[-.12,.6,-.05],s:[.13,.5,.15],part:2,limb:-1},{c:[.2,1.2,.2],s:[.08,.08,.5],part:1},{c:[-.2,1.2,.2],s:[.08,.08,.5],part:1}])}function Dc(){let e=new E(1,1);return e.rotateX(-Math.PI/2),e}function Oc(e){let t=()=>{let t=new Float32Array(e*8);for(let n=0;n<e;n++)t[n*8+4]=-1;let n=new Ee(t,8,1);return n.setUsage(a),n};return{a:t(),b:t(),cap:e}}function kc(e,t){e.setAttribute(`aA0`,new $e(t.a,4,0)),e.setAttribute(`aA1`,new $e(t.a,4,4)),e.setAttribute(`aB0`,new $e(t.b,4,0)),e.setAttribute(`aB1`,new $e(t.b,4,4))}function Ac(e,t=-1){return{uAlpha:{value:1},uFlip:{value:0},uHalf:{value:e},uNight:{value:0},uDay:{value:1},uPick:{value:t}}}var jc=`
attribute vec4 aA0; attribute vec4 aA1; attribute vec4 aB0; attribute vec4 aB1;
uniform float uAlpha; uniform float uFlip; uniform float uHalf; uniform float uPick;
vec3 agPos; float agHead; float agKind; float agPhase; float agFlags; float agScale; float agSeed;
void agentState() {
  vec4 p0 = mix(aA0, aB0, uFlip); vec4 i0 = mix(aA1, aB1, uFlip);
  vec4 p1 = mix(aB0, aA0, uFlip); vec4 i1 = mix(aB1, aA1, uFlip);
  agKind = i1.x;
  agFlags = i1.z;
  bool fresh = i0.x < 0.0 || mod(floor(agFlags / 2.0), 2.0) > 0.5;
  float a = fresh ? 1.0 : uAlpha;
  agPos = mix(p0.xyz, p1.xyz, a);
  float dh = p1.w - p0.w;
  dh = mod(dh + 3.14159265, 6.2831853) - 3.14159265;
  agHead = fresh ? p1.w : p0.w + dh * a;
  float dp = i1.y - i0.y;
  dp = mod(dp + 3.14159265, 6.2831853) - 3.14159265;
  agPhase = fresh ? i1.y : i0.y + dp * a;
  agScale = fresh ? i1.w : mix(i0.w, i1.w, a);
  bool want = uPick < -1.5 ? true : uPick < 0.0 ? abs(agKind - 1.0) > 0.5 : abs(agKind - uPick) < 0.5;
  if (agKind < 0.0 || !want || abs(agPos.x) > uHalf || abs(agPos.z) > uHalf) agScale = 0.0;
  agSeed = fract(sin(float(gl_InstanceID) * 12.9898) * 43758.5453);
}
vec3 agentPlace(vec3 p) {
  float c = cos(agHead), s = sin(agHead);
  return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c) * agScale + agPos;
}
vec3 agentTurn(vec3 n) {
  float c = cos(agHead), s = sin(agHead);
  return vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c);
}
`;function Mc(e,t){let n=new f({roughness:.6,metalness:0,envMapIntensity:.2});return n.onBeforeCompile=n=>{Object.assign(n.uniforms,t),n.vertexShader=n.vertexShader.replace(`#include <common>`,`#include <common>
${jc}
attribute float aPart; attribute float aLimb;
uniform float uNight;
varying vec3 vCol; varying vec3 vEmit; varying float vGloss;
vec3 pick(float h, vec3 a, vec3 b, vec3 c, vec3 d, vec3 e, vec3 f) {
  return h < 0.32 ? a : h < 0.5 ? b : h < 0.64 ? c : h < 0.76 ? d : h < 0.88 ? e : f;
}`).replace(`#include <beginnormal_vertex>`,`agentState();
vec3 objectNormal = agentTurn(normal);
#ifdef USE_TANGENT
vec3 objectTangent = vec3(tangent.xyz);
#endif`).replace(`#include <begin_vertex>`,`vec3 lp = position;
${Nc(e)}
vec3 transformed = agentPlace(lp);
${Pc(e)}`),n.fragmentShader=n.fragmentShader.replace(`#include <common>`,`#include <common>
varying vec3 vCol; varying vec3 vEmit; varying float vGloss;`).replace(`vec4 diffuseColor = vec4( diffuse, opacity );`,`vec4 diffuseColor = vec4( pow(vCol * vec3(1.03, 1.0, 0.94), vec3(2.2)), opacity );`).replace(`#include <roughnessmap_fragment>`,`float roughnessFactor = mix(roughness, 0.18, vGloss);`).replace(`#include <emissivemap_fragment>`,`#include <emissivemap_fragment>
totalEmissiveRadiance += vEmit;`)},n.customProgramCacheKey=()=>`agent-${e}`,n}function Nc(e){return e===`ped`?`
float sw = sin(agPhase);
if (abs(aLimb) > 0.5 && abs(aLimb) < 1.5) {
  float hip = 0.86;
  float k = max(0.0, hip - lp.y) / hip;
  lp.z += sign(aLimb) * sw * 0.32 * k;
  lp.y += abs(sw) * 0.02 * k;
} else if (abs(aLimb) > 1.5) {
  float sh = 1.42;
  float k = max(0.0, sh - lp.y) / 0.6;
  lp.z -= sign(aLimb) * sw * 0.22 * k;
}
lp.y += abs(cos(agPhase)) * 0.025;`:e===`bike`?`
if (abs(aLimb) > 0.5) {
  float k = clamp((0.85 - lp.y) / 0.5, 0.0, 1.0);
  float a = agPhase + (aLimb > 0.0 ? 0.0 : 3.14159265);
  lp.y += cos(a) * 0.13 * k;
  lp.z += sin(a) * 0.13 * k;
}`:``}function Pc(e){let t=`
float brake = mod(agFlags, 2.0);
vEmit = vec3(0.0);
if (aPart > 1.5 && aPart < 2.5) vEmit = vec3(1.0, 0.93, 0.78) * (0.15 + 3.2 * uNight);
if (aPart > 2.5 && aPart < 3.5) vEmit = vec3(1.0, 0.08, 0.04) * (0.08 + 1.4 * uNight + brake * (1.2 + 1.2 * uNight));`;return e===`veh`?`
vGloss = 0.0;
vec3 paint = pick(agSeed, vec3(0.86), vec3(0.08), vec3(0.55, 0.56, 0.58), vec3(0.34, 0.35, 0.37), vec3(0.1, 0.17, 0.32), agKind > 2.5 ? vec3(0.9, 0.9, 0.88) : vec3(0.55, 0.08, 0.07));
if (agKind > 2.5) paint = mix(paint, vec3(0.92, 0.92, 0.9), 0.6);
vCol = paint;
if (aPart > 0.5 && aPart < 1.5) { vCol = vec3(0.05, 0.07, 0.09); vGloss = 1.0; }
if (aPart > 3.5) vCol = vec3(0.04);
if (aPart > 1.5 && aPart < 2.5) vCol = vec3(0.9, 0.88, 0.8);
if (aPart > 2.5 && aPart < 3.5) vCol = vec3(0.45, 0.04, 0.03);
${t}
// vans and trucks: longer, taller boxes of the same car
if (agKind > 1.5) { transformed = agentPlace(lp * (agKind > 2.5 ? vec3(1.3, 2.0, 1.9) : vec3(1.08, 1.3, 1.17))); }`:e===`bus`?`
vGloss = 0.0;
vCol = vec3(0.9, 0.9, 0.88); // SEPTA's white bus
if (aPart > 0.5 && aPart < 1.5) { vCol = vec3(0.06, 0.08, 0.1); vGloss = 1.0; }
if (aPart < 0.5 && lp.y < 0.7 && lp.y > 0.45) vCol = vec3(0.12, 0.28, 0.62);
if (aPart > 3.5) vCol = vec3(0.04);
if (aPart > 1.5 && aPart < 2.5) vCol = vec3(0.9, 0.88, 0.8);
if (aPart > 2.5 && aPart < 3.5) vCol = vec3(0.45, 0.04, 0.03);
${t}`:e===`ped`?`
vGloss = 0.0;
vEmit = vec3(0.0);
float s2 = fract(agSeed * 7.13);
float s3 = fract(agSeed * 3.71);
vec3 top = pick(agSeed, vec3(0.12, 0.13, 0.16), vec3(0.85, 0.84, 0.8), vec3(0.42, 0.18, 0.16), vec3(0.2, 0.3, 0.45), vec3(0.55, 0.5, 0.42), vec3(0.3, 0.38, 0.3));
vec3 legs = s2 < 0.55 ? vec3(0.1, 0.11, 0.14) : s2 < 0.8 ? vec3(0.2, 0.24, 0.34) : vec3(0.45, 0.4, 0.33);
vec3 skin = s3 < 0.3 ? vec3(0.36, 0.24, 0.17) : s3 < 0.6 ? vec3(0.62, 0.45, 0.34) : vec3(0.85, 0.68, 0.56);
vCol = aPart < 0.5 ? top : aPart < 1.5 ? legs : skin;`:`
vGloss = 0.0;
vEmit = vec3(0.0);
float s2 = fract(agSeed * 7.13);
vec3 top = pick(agSeed, vec3(0.12, 0.13, 0.16), vec3(0.9, 0.5, 0.1), vec3(0.2, 0.3, 0.45), vec3(0.85, 0.84, 0.8), vec3(0.3, 0.38, 0.3), vec3(0.6, 0.15, 0.2));
vCol = aPart < 0.5 ? (s2 < 0.5 ? vec3(0.1) : vec3(0.2, 0.25, 0.3)) : aPart < 1.5 ? top : aPart < 2.5 ? vec3(0.12, 0.13, 0.16) : aPart < 3.5 ? vec3(0.62, 0.45, 0.34) : vec3(0.04);`}function Fc(e,t){return new le({uniforms:t,transparent:!0,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-2,polygonOffsetUnits:-2,vertexShader:`
${jc}
uniform float uDay;
varying vec2 vUv; varying float vA;
void main() {
  agentState();
  vec2 sz = ${e===`ped`?`vec2(0.9, 0.9)`:e===`bike`?`vec2(0.8, 2.0)`:e===`bus`?`vec2(3.3, 12.8)`:`agKind > 2.5 ? vec2(3.0, 9.2) : agKind > 1.5 ? vec2(2.5, 5.9) : vec2(2.4, 5.1)`};
  vec3 p = vec3(position.x * sz.x, 0.04, position.z * sz.y);
  vec3 w = agentPlace(p);
  vUv = position.xz * 2.0;
  vA = (agScale > 0.0 ? 1.0 : 0.0) * mix(0.18, 0.42, uDay);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(w, 1.0);
}`,fragmentShader:`
varying vec2 vUv; varying float vA;
void main() {
  float r = length(vUv);
  float a = vA * pow(clamp(1.0 - r, 0.0, 1.0), 1.6);
  if (a < 0.003) discard;
  gl_FragColor = vec4(0.04, 0.03, 0.06, a);
}`})}function Ic(e){return new le({uniforms:e,transparent:!0,depthWrite:!1,blending:2,polygonOffset:!0,polygonOffsetFactor:-3,polygonOffsetUnits:-3,vertexShader:`
${jc}
uniform float uNight;
varying vec2 vUv; varying float vA;
void main() {
  agentState();
  bool bus = abs(agKind - 1.0) < 0.5;
  vec3 p = vec3(position.x * (bus ? 3.4 : 3.0), 0.05, (position.z + 0.5) * 11.0 + (bus ? 6.0 : 2.25));
  vec3 w = agentPlace(p);
  vUv = vec2(position.x * 2.0, position.z + 0.5);
  vA = (agScale > 0.0 ? 1.0 : 0.0) * uNight;
  if (agKind < 0.0 || abs(agPos.x) > uHalf || abs(agPos.z) > uHalf) vA = 0.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(w, 1.0);
}`,fragmentShader:`
varying vec2 vUv; varying float vA;
void main() {
  float a = vA * 0.32 * (1.0 - vUv.y) * pow(clamp(1.0 - abs(vUv.x) * (1.0 - 0.45 * vUv.y), 0.0, 1.0), 1.5) * smoothstep(0.0, 0.08, vUv.y);
  if (a < 0.002) discard;
  gl_FragColor = vec4(vec3(1.0, 0.86, 0.62) * a, 1.0);
}`})}var Lc=Object.assign({"../scene/frameloop.ts":tn}),Rc=Object.values(Lc)[0]?.keepAwake??null,zc=Object.values(Lc)[0]?.wake??null;function Bc(){let e=un.getState(),t=W.getState();Rc?.(`traffic`,e.on&&e.net!=null&&t.mode===`model`)}un.subscribe(Bc),W.subscribe((e,t)=>{e.mode!==t.mode&&Bc()}),typeof window<`u`&&new URLSearchParams(location.search).get(`perf`)===`1`&&Object.assign(window,{__traffic:un,__sun:Vt});var Vc={ped:2.2,bike:1.5,carDetail:2.6};function Hc(e,t){let n=new x;n.name=`traffic`,n.visible=!1;let r={veh:Oc(t.veh+160),ped:Oc(t.ped),bike:Oc(t.bike)},i={veh:Ac(e.half,-1),bus:Ac(e.half,1),ped:Ac(e.half),bike:Ac(e.half)},a={veh:r.veh,bus:r.veh,ped:r.ped,bike:r.bike},o={near:Cc(!0),far:Cc(!1)};kc(o.near,r.veh),kc(o.far,r.veh);let s={veh:o.near,bus:wc(),ped:Tc(),bike:Ec()},c=[o.far],l=(e,t,r,i=0)=>{let a=new nt(e,t,r);return a.frustumCulled=!1,a.castShadow=!1,a.renderOrder=i,c.push(e,t),n.add(a),a},u={},d={};for(let e of[`veh`,`bus`,`ped`,`bike`]){e!==`veh`&&kc(s[e],a[e]);let t=Dc();kc(t,a[e]),d[e]=l(t,Fc(e,i[e]),a[e].cap,1),u[e]=l(s[e],Mc(e,i[e]),a[e].cap,2),u[e].receiveShadow=!0}let f=Dc();kc(f,r.veh);let p=Ac(e.half,-2),m=l(f,Ic(p),r.veh.cap,3);i.beam=p;let h=(e,t)=>new Be({color:e,transparent:!0,opacity:t,depthTest:!1,depthWrite:!1}),g=new we(new Le,h(`#7c3aed`,1));g.renderOrder=20,g.frustumCulled=!1;let _=new we(Wc(e),h(`#7c3aed`,.85));return _.renderOrder=19,_.frustumCulled=!1,_.visible=!1,n.add(g,_),c.push(g.geometry,g.material,_.geometry,_.material),{group:n,snaps:r,U:i,meshes:u,blobs:d,beams:m,car:o,sel:g,counted:_,flip:{veh:0,ped:0,bike:0},used:{veh:[0,0],ped:[0,0],bike:[0,0],bus:[0,0]},arrived:0,interval:100,caps:t,dispose:()=>c.forEach(e=>e.dispose())}}function Uc(e,t){let n=[];for(let r of t)for(let t=e.linkLane0[r];t<e.linkLane0[r+1];t++)for(let r=e.segStart[t];r<e.segStart[t+1]-1;r++)n.push(e.pts[r*3],e.pts[r*3+1]+.35,e.pts[r*3+2],e.pts[r*3+3],e.pts[r*3+4]+.35,e.pts[r*3+5]);let r=new Le;return r.setAttribute(`position`,new B(n,3)),r}function Wc(e){let t=[];for(let n=0;n<e.nLinks;n++)e.volFlag[n*3]>0&&t.push(n);return Uc(e,t)}function Gc(e,t,n,r=14){let i=-1,a=r*r;for(let r=0;r<e.nLanes;r++){let o=e.segStart[r],s=e.segStart[r+1];for(let c=o;c<s-1;c++){let o=e.pts[c*3],s=e.pts[c*3+2],l=e.pts[c*3+3]-o,u=e.pts[c*3+5]-s,d=l*l+u*u,f=d>0?Math.max(0,Math.min(1,((t-o)*l+(n-s)*u)/d)):0,p=(o+l*f-t)**2+(s+u*f-n)**2;p<a&&(a=p,i=r)}}if(i<0)return-1;for(let t=0;t<e.nLinks;t++)if(i>=e.linkLane0[t]&&i<e.linkLane0[t+1])return t;return-1}var Kc=e=>{let t=new Date(`${e}T12:00:00Z`).getUTCDay();return t===0?4:t===6?2:1};function qc({model:e}){let t=un(e=>e.on),n=un(e=>e.net),r=un(e=>e.caps),{camera:i,invalidate:a}=me(),o=e.layers.find(e=>e.info.id===`ground`)??e.layers[0],s=(0,Y.useMemo)(()=>mt(e.ref.info),[e]);(0,Y.useEffect)(()=>(W.getState().tool===`traffic`&&un.getState().set({on:!0}),W.subscribe((e,t)=>{e.tool===`traffic`&&t.tool!==`traffic`&&un.getState().set({on:!0})})),[]),(0,Y.useEffect)(()=>{if(!t)return;let n=un.getState();n.net||n.data===`loading`||(n.set({data:`loading`}),gn(e.ref.base).then(e=>un.getState().set({net:e,data:e?`ready`:`missing`})))},[t,e]);let c=(0,Y.useMemo)(()=>n?Hc(n,r):null,[n,r]);(0,Y.useEffect)(()=>{if(c)return o.group.add(c.group),()=>{o.group.remove(c.group),c.dispose()}},[c,o]);let l=(0,Y.useRef)(null),u=(0,Y.useRef)({key:``,at:0,written:-1,wroteAt:0,storeAt:0,slowSince:0});(0,Y.useEffect)(()=>{if(!t||!n||!c)return;let e=new Worker(new URL(`/pixel-axon/assets/sim.worker-CYYRxcU7.js`,``+import.meta.url),{type:`module`});l.current=e;let r=new Set,i=t=>{let n=performance.now();c.interval=c.arrived?Math.min(250,Math.max(60,n-c.arrived)):100,c.arrived=n;for(let e of[`veh`,`ped`,`bike`]){let n=c.snaps[e],r=t[e],i=c.flip[e]===0?n.a:n.b;r.length===i.array.length&&i.array.set(r),i.needsUpdate=!0,c.flip[e]=1-c.flip[e],c.used[e]=[c.used[e][1],t.used[e]]}c.used.bus=[c.used.bus[1],t.used.bus];let r=[t.veh.buffer,t.ped.buffer,t.bike.buffer];e.postMessage({type:`return`,bufs:r},r);let i=un.getState(),o=u.current;if(t.mode===`sim`&&i.playing&&!Vt.getState().playing&&n-o.wroteAt>240){let e=t.t/60;o.written=e,o.wroteAt=n,Vt.getState().set({minutes:e})}t.mode===`sim`&&i.mode===`auto`&&t.stepMs>8?o.slowSince?n-o.slowSince>3e3&&i.set({slow:!0}):o.slowSince=n:o.slowSince=0,(n-o.storeAt>500||i.running!==t.mode)&&(o.storeAt=n,i.set({running:t.mode,alive:t.alive,oneIn:t.oneIn,stepMs:t.stepMs})),a(),zc?.(2)};return e.onmessage=t=>{let n=t.data;n.type===`snap`?i(n):n.type===`ready`&&Sn({post:t=>e.postMessage(t),on:e=>(r.add(e),()=>r.delete(e))});for(let e of r)e(n)},e.onerror=e=>console.warn(`traffic worker:`,e.message),e.postMessage({type:`init`,net:n}),u.current.key=``,()=>{Sn(null),e.terminate(),l.current=null,c.arrived=0,un.getState().set({running:null,alive:{veh:0,ped:0,bike:0,bus:0}})}},[t,n,c,a]),(0,Y.useEffect)(()=>{if(n)return W.subscribe((e,t)=>{if(e.probe===t.probe||!e.probe||!un.getState().on)return;let r=Gc(n,e.probe.x,e.probe.z);un.getState().set({link:r>=0?r:null}),r>=0&&W.getState().set({detail:`traffic`})})},[n]);let d=un(e=>e.link);(0,Y.useEffect)(()=>{if(!c||!n)return;let e=[];if(d!=null)for(let t=0;t<n.nLinks;t++)n.linkEdge[t]===n.linkEdge[d]&&e.push(t);c.sel.geometry.dispose(),c.sel.geometry=Uc(n,e),a()},[c,n,d,a]);let f=(0,Y.useRef)({key:``,night:0,day:1});return(0,Y.useEffect)(()=>(Bc(),()=>Rc?.(`traffic`,!1)),[]),Ae(()=>{if(!c)return;let t=W.getState(),n=un.getState(),r=Vt.getState(),d=e.layers.indexOf(o),p=n.on&&t.mode===`model`&&t.modelIn>.5&&!t.real&&t.modelVisible[d]!==!1;c.group.visible=p;let m=l.current;if(!m)return;let h=performance.now(),g=u.current,_=r.playing,v=n.mode===`flow`||_||n.mode===`auto`&&n.slow?`flow`:`sim`,y=v===`sim`&&n.playing?n.speed:0,b=g.written>=0&&Math.abs(r.minutes-g.written)>.05,x=`${v}|${y}|${JSON.stringify(n.show)}|${n.caps.veh},${n.caps.ped},${n.caps.bike}|${r.date}`,S=v===`sim`&&(b||g.written<0);if((x!==g.key||S||v===`flow`&&h-g.at>120&&Math.abs(r.minutes-g.written)>.001)&&(m.postMessage({type:`clock`,t:r.minutes*60,speed:y,mode:v,show:n.show,caps:n.caps,jump:S,days:Kc(r.date)}),g.key=x,g.at=h,g.written=r.minutes),!p)return;let C=c.arrived?Math.min(1,(h-c.arrived)/c.interval):1,w=`${r.date}|${Math.round(r.minutes)}`;if(s&&w!==f.current.key){let e=Ft(r.date,r.minutes,s);f.current={key:w,night:gc(e.el),day:hc(e.el)}}for(let[e,t]of Object.entries(c.U)){let n=e===`ped`?`ped`:e===`bike`?`bike`:`veh`;t.uAlpha.value=C,t.uFlip.value=c.flip[n],t.uNight.value=f.current.night,t.uDay.value=f.current.day}let T=i,E=T.isOrthographicCamera?T.zoom:10,D=n.show.ped&&E>=Vc.ped,O=n.show.bike&&E>=Vc.bike,k=e=>Math.max(c.used[e][0],c.used[e][1]);c.meshes.veh.count=c.blobs.veh.count=c.beams.count=n.show.veh||n.show.bus?k(`veh`):0,c.meshes.bus.count=c.blobs.bus.count=n.show.bus?k(`bus`):0,c.meshes.ped.count=c.blobs.ped.count=D?k(`ped`):0,c.meshes.bike.count=c.blobs.bike.count=O?k(`bike`):0,c.beams.visible=f.current.night>.02;let A=E>=Vc.carDetail?c.car.near:c.car.far;c.meshes.veh.geometry!==A&&(c.meshes.veh.geometry=A),c.counted.visible=n.counted,C<1&&a()}),null}var Jc=new Map;function Yc(e){let t=St(e,`street_furniture.json`),n=Jc.get(t);return n||(n=fetch(t).then(e=>e.ok&&(e.headers.get(`content-type`)??``).includes(`json`)?e.json():null).catch(()=>null),Jc.set(t,n)),n}var Xc=(e,t)=>{let n=new k(t),r=e.attributes.position.count,i=new Float32Array(r*3);for(let e=0;e<r;e++)n.toArray(i,e*3);return e.setAttribute(`color`,new j(i,3)),e},Zc=(e,t,n,r,i,a,o)=>Xc(new l(e,t,n).translate(r,i,a),o),Qc=(e,t,n,r,i,a,o=6)=>Xc(new y(e,e,t,o,1,!0).translate(n,r+t/2,i),a),$c=e=>{let t=e.map(e=>e.index?e.toNonIndexed():e);t.forEach(e=>e.deleteAttribute(`uv`));let n=Rn(t);return n.computeBoundingSphere(),n},el=`#2f3133`;function tl(){let e=[Zc(.05,1.7,.05,0,7.6,0,`#3a3a3a`)];for(let t=0;t<4;t++){let n=t*Math.PI/2,r=Zc(.34,1.1,.26,.24,6.1499999999999995,0,`#2a2a22`).rotateY(n);e.push(r)}return e.push(Zc(.2,.12,.2,0,6.76,0,`#2a2a22`)),$c(e)}function nl(){let e=[],t=[`#ff3b30`,`#ffb020`,`#2ee88a`];for(let n=0;n<4;n++)t.forEach((t,r)=>e.push(Zc(.03,.22,.2,.385,6.4799999999999995-r*.33,0,t).rotateY(n*Math.PI/2)));return $c(e)}function rl(){return $c([Zc(.22,.95,.16,0,.475,0,`#3b3f45`),Zc(.24,.08,.2,0,.95,0,`#0b72b9`)])}function il(){return $c([Zc(.55,2.1,.35,0,1.05,0,`#0b72b9`),Zc(.45,.5,.02,0,1.45,.18,`#d9e8f5`)])}var al=.85;function ol(){return $c([Qc(.04,2.9,0,0,0,`#6b6f73`),Zc(.03,.62,.46,0,2.55,0,`#f4f4f2`),Zc(.035,.16,.46,0,2.78,0,`#1f4fa3`),Zc(.035,.1,.46,0,2.32,0,`#e53935`)])}var sl=6.5;function cl(){return $c([Qc(.12,.08,0,0,0,el,8),Qc(.065,1,0,0,0,el,6)])}function ll(){return $c([Zc(.36,.46,.36,0,.23,0,`#ffffff`),Zc(.44,.06,.44,0,.49,0,el)])}function ul(){return $c([Qc(.014,1,0,0,0,el,6),Zc(.22,.008,.012,.11,.985,0,el)])}function dl(){return Zc(.075,.018,.032,.21,.97,0,`#ffffff`)}function fl(){return new f({vertexColors:!0,roughness:.7,metalness:.1})}function pl(e,t,n){let r=new nt(e,t,Math.max(1,n.length)),i=new U,a=new v,o=new H(0,1,0),s=new H,c=new H;return n.forEach((e,t)=>{a.setFromAxisAngle(o,e.yaw),i.compose(s.set(...e.p),a,e.s?c.set(...e.s):c.set(1,1,1)),r.setMatrixAt(t,i)}),r.count=n.length,r.instanceMatrix.needsUpdate=!0,r.computeBoundingSphere(),r.castShadow=!1,r.receiveShadow=!1,r}var ml=(e,t)=>Math.atan2(-t,e),hl=128,gl=350,_l=.01,vl=.3,yl=class{gl;probe;cubeRT=new s(hl,{type:ue,generateMipmaps:!1});cam;pmrem;target=null;sun=new H(0,-2,0);night=-1;movedAt=0;pending=!0;ev=1;applied=[];captures=0;lastMs=0;split=[0,0];constructor(e,t){this.gl=e,this.probe=t,this.cam=new p(1,4e3,this.cubeRT),this.pmrem=new be(e),this.pmrem.compileCubemapShader()}update(e,t,n,r,i){let a=e.uniforms.uSunW.value,o=e.uniforms.uNight.value;(a.angleTo(this.sun)>_l||Math.abs(o-this.night)>.02)&&(this.sun.copy(a),this.night=o,this.movedAt=i,this.pending=!0);let s=o>vl;this.pending&&!s&&r&&i-this.movedAt>gl&&(this.pending=!1,this.capture(e,t,n));let c=s||!this.target?null:this.target.texture,l=c?t.environmentIntensity/this.ev:1;for(let t of e.buildings){let e=t.material;e.envMap!==c&&(e.envMap=c,this.applied.includes(e)||this.applied.push(e)),e.envMapIntensity=l}}capture(e,t,n){let r=performance.now(),i=this.gl;n.updateWorldMatrix(!0,!1),this.cam.position.copy(this.probe).applyMatrix4(n.matrixWorld),this.cam.updateMatrixWorld();let a={bg:t.background,bgI:t.backgroundIntensity,bgB:t.backgroundBlurriness,auto:i.shadowMap.autoUpdate,need:i.shadowMap.needsUpdate,target:i.getRenderTarget()};this.ev=t.environmentIntensity,t.background=e.env,t.backgroundIntensity=this.ev,t.backgroundBlurriness=0,i.shadowMap.autoUpdate=i.shadowMap.needsUpdate=!1,this.cam.update(i,t);let o=performance.now();t.background=a.bg,t.backgroundIntensity=a.bgI,t.backgroundBlurriness=a.bgB,i.shadowMap.autoUpdate=a.auto,i.shadowMap.needsUpdate=a.need,this.target=this.pmrem.fromCubemap(this.cubeRT.texture,this.target??null),i.setRenderTarget(a.target),this.captures++,this.lastMs=performance.now()-r,this.split=[o-r,this.lastMs-(o-r)]}release(){for(let e of this.applied)e.envMap=null,e.envMapIntensity=1;this.applied=[]}dispose(){this.release(),this.cubeRT.dispose(),this.target?.dispose(),this.pmrem.dispose()}},bl=typeof location<`u`?new URLSearchParams(location.search):new URLSearchParams,xl=bl.get(`street`)!==`0`,Sl=bl.get(`glassenv`)!==`0`,Cl=1.6,wl=7;function Tl({model:e}){let[t,n]=(0,Y.useState)(null);return(0,Y.useEffect)(()=>{let t=!0;return Yc(e.ref).then(e=>t&&n(e)),()=>{t=!1}},[e]),(0,$.jsxs)($.Fragment,{children:[t&&xl?(0,$.jsx)(El,{model:e,data:t}):null,t&&Sl?(0,$.jsx)(kl,{model:e,data:t}):null]})}function El({model:e,data:t}){let{gl:n,camera:r}=me(),i=e.layers.find(e=>e.info.id===`ground`)??e.layers[0],a=(0,Y.useMemo)(()=>Ol(t),[t]),o=me(e=>e.scene);(0,Y.useEffect)(()=>(i.group.add(a.group),n.compileAsync(a.group,r,o).catch(()=>{}),()=>{i.group.remove(a.group),a.dispose()}),[i,a,n,r,o]);let s=(0,Y.useMemo)(()=>new k(`#d8d6cf`),[]),c=(0,Y.useMemo)(()=>new k(`#ffd9a0`).multiplyScalar(2.2),[]);return Ae(()=>{let e=W.getState(),t=r,n=t.isOrthographicCamera?t.zoom:4;if(a.group.visible=e.mode===`model`&&e.modelIn>.98&&n>=Cl,!a.group.visible)return;let i=_c()?.night??0;i!==a.night&&(a.night=i,a.lampMat.color.copy(s).lerp(c,i),a.lensMat.color.setScalar(.85+.6*i))}),(0,Y.useEffect)(()=>{let e=n.domElement,t=0,i=null,o=null,s=new H,c=new H,l=()=>{t=0;let n=i,l=W.getState(),u=()=>{o&&l.hover===o&&l.set({hover:null}),o=null};if(!n||n.buttons||!a.group.visible)return u();if(l.hover&&l.hover!==o)return;let d=e.getBoundingClientRect(),f=n.clientX-d.left,p=n.clientY-d.top;a.group.updateWorldMatrix(!0,!1);let m=a.group.matrixWorld,h=null,g=wl;for(let e of a.spots){if(s.copy(e.a).applyMatrix4(m).project(r),s.z>1||s.z<-1)continue;c.copy(e.b).applyMatrix4(m).project(r);let t=(s.x*.5+.5)*d.width,n=(-s.y*.5+.5)*d.height,i=(c.x*.5+.5)*d.width,a=(-c.y*.5+.5)*d.height,o=i-t,l=a-n,u=Math.max(0,Math.min(1,((f-t)*o+(p-n)*l)/Math.max(1e-6,o*o+l*l))),_=Math.hypot(f-t-u*o,p-n-u*l);_<g&&(g=_,h=e)}if(!h)return u();o={x:f,y:p,text:h.text},l.set({hover:o})},u=e=>{e.pointerType!==`touch`&&(i=e,t||=requestAnimationFrame(l))},d=()=>{i=null,t||=requestAnimationFrame(l)};return e.addEventListener(`pointermove`,u),e.addEventListener(`pointerleave`,d),()=>{e.removeEventListener(`pointermove`,u),e.removeEventListener(`pointerleave`,d),t&&cancelAnimationFrame(t);let n=W.getState();o&&n.hover===o&&n.set({hover:null})}},[n,r,a]),null}var Dl=`Real position, generic model`;function Ol(e){let t=new x;t.name=`street-furniture`;let n=fl(),r=new c({vertexColors:!0,color:`#d8d6cf`}),i=new c({vertexColors:!0}),a=[],o=[],s=(e,n,r,i)=>{if(!r.length)return;o.push(e);let a=pl(e,n,r);a.name=i,t.add(a)},l=(e,t=0)=>new H(e[0],e[1]+t,e[2]),u=e.sources;s(tl(),n,e.signals,`signals`),s(nl(),i,e.signals,`signal-lenses`);for(let t of e.signals)a.push({a:l(t.p,5.4),b:l(t.p,8.6),text:[`Traffic signal`,t.src===`city`?`Signalised intersection, City of Philadelphia Intersection Controls`:`OpenStreetMap traffic signal (not in the City's list)`,Dl,`Heads hung over the intersection node: the real poles and arms are not in the data`]});let d=[],f=[];for(let t of e.docks){let e=Math.max(1,t.cap),n=Math.cos(t.yaw),r=-Math.sin(t.yaw),i=(e+1)*al/2;f.push({p:[t.p[0]-n*i,t.p[1],t.p[2]-r*i],yaw:t.yaw});for(let a=0;a<e;a++){let e=-i+(a+1)*al;d.push({p:[t.p[0]+n*e,t.p[1],t.p[2]+r*e],yaw:t.yaw})}let o=[l([t.p[0]-n*i,t.p[1],t.p[2]-r*i],.2),l([t.p[0]+n*i,t.p[1],t.p[2]+r*i],1)];a.push({a:o[0],b:o[1],text:[`Indego station: ${t.name??t.id}`,`${t.cap||`?`} docks (bikes + free docks in the GBFS feed, ${u.indego.fetched})`,Dl,`Position from Indego GBFS; the row's direction is inferred (along the nearest street)`]})}s(rl(),n,d,`indego-docks`),s(il(),n,f,`indego-kiosks`),s(ol(),n,e.bus_stops,`bus-stops`);for(let t of e.bus_stops)a.push({a:l(t.p),b:l(t.p,2.9),text:[`SEPTA bus stop: ${t.name??t.id}`,t.routes.length?`Route${t.routes.length>1?`s`:``} ${t.routes.join(`, `)} (GTFS ${u.bus_stops.release??``})`:`SEPTA GTFS`,Dl,`Position from SEPTA GTFS; the sign's facing is inferred; shelters not shown`]});let p=e.lights.filter(e=>(e.h??9.1)<=sl),m=e.lights.filter(e=>(e.h??9.1)>sl),h=e=>ml(e.arm[0],e.arm[1]);s(cl(),n,p.map(e=>({p:e.p,yaw:0,s:[1,(e.h??4.6)-.5,1]})),`lantern-poles`),s(ll(),r,p.map(e=>({p:[e.p[0],e.p[1]+(e.h??4.6)-.5,e.p[2]],yaw:h(e)})),`lantern-heads`);let g=m.map(e=>{let t=e.h??9.1;return{p:e.p,yaw:h(e),s:[t,t,t]}});s(ul(),n,g,`arm-poles`),s(dl(),r,g,`arm-heads`);for(let t of e.lights){let e=t.h??9.1;a.push({a:l(t.p),b:l(t.p,e),text:[`Street light`,`City pole ${t.pole??``}${t.type?` (type ${t.type})`:``}, ${t.h?`${t.h} m`:`height not recorded`}, ${t.n} lamp${t.n>1?`s`:``}`,Dl,`Position from the City's Street Poles; the arm's direction is inferred`]})}return{group:t,spots:a,lampMat:r,lensMat:i,night:-1,dispose(){o.forEach(e=>e.dispose()),[n,r,i].forEach(e=>e.dispose())}}}function kl({model:e,data:t}){let{gl:n,scene:r}=me(),i=W(e=>e.look),a=(0,Y.useRef)(null),o=(0,Y.useRef)(null),s=e.layers.find(e=>e.info.id===`ground`)??e.layers[0];return(0,Y.useEffect)(()=>{if(i!==`real`||!t.env_probe)return;let r=!0,s=t.env_probe.p;return vo(e,n).then(e=>{r&&e&&(o.current=e,a.current=new yl(n,new H(s[0],s[1],s[2])))}).catch(()=>{}),()=>{r=!1,a.current?.dispose(),a.current=null,o.current=null}},[i,e,n,t]),Ae(()=>{let e=a.current,t=o.current;if(!e||!t)return;let n=W.getState(),i=s.group.parent??s.group;e.update(t,r,i,n.mode===`model`&&n.explode<.002&&n.modelIn>.999&&!n.lookBusy,performance.now())}),null}var Al=`#ffffff`;function jl(e,t,n){return new le({uniforms:{uColor:{value:new k(e)},uOpacity:{value:t},uHatch:{value:+!!n}},vertexShader:`
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,fragmentShader:`
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uHatch;
      varying vec3 vPos;
      void main() {
        float a = uOpacity;
        if (uHatch > 0.5) {
          float t = (vPos.x + vPos.z) / 9.0;
          float f = abs(fract(t) - 0.5);
          float w = fwidth(t);
          a *= mix(0.45, 1.35, smoothstep(0.25 - w, 0.25 + w, f));
        }
        gl_FragColor = vec4(uColor, min(a, 0.95));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,transparent:!0,depthWrite:!1,side:2,polygonOffset:!0,polygonOffsetFactor:-2,polygonOffsetUnits:-4})}function Ml(){return new le({uniforms:{uShallow:{value:new k(kn.shallow)},uDeep:{value:new k(kn.deep)},uSky:{value:new k(`#eef4ff`)}},vertexShader:`
      attribute float aSurf;
      varying float vDepth;
      varying vec3 vWorld;
      void main() {
        vDepth = aSurf - position.y;
        vec3 p = vec3(position.x, max(position.y, aSurf), position.z);
        vec4 w = modelMatrix * vec4(p, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,fragmentShader:`
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      uniform vec3 uSky;
      varying float vDepth;
      varying vec3 vWorld;
      void main() {
        float d = vDepth;
        if (d <= 0.01) discard;
        float t = 1.0 - exp(-d / 1.8);
        vec3 c = mix(uShallow, uDeep, t);
        // a faint line at every whole metre of depth, so depth reads from above
        float w = fwidth(d);
        float f = abs(fract(d + 0.5) - 0.5);
        c = mix(c, uDeep * 0.7, (1.0 - smoothstep(0.0, 1.2 * w, f)) * step(0.6, d) * 0.35);
        // the sky in the water at a glancing view
        vec3 v = normalize(cameraPosition - vWorld);
        c = mix(c, uSky, pow(1.0 - clamp(v.y, 0.0, 1.0), 4.0) * 0.45);
        float a = mix(0.5, 0.86, t) * smoothstep(0.0, 0.12, d);
        gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,transparent:!0,depthWrite:!1,side:2})}function Nl(e,t){let n=[];for(let r of e)for(let e=0;e+5<r.length;e+=3)n.push(r[e],t??r[e+1],r[e+2],r[e+3],t??r[e+4],r[e+5]);return n}function Pl(e,t,n,r,i){let a=0,o=1,s=n-e,c=r-t;for(let[n,r]of[[-s,e+i],[s,i-e],[-c,t+i],[c,i-t]])if(n===0){if(r<0)return null}else{let e=r/n;if(n<0?a=Math.max(a,e):o=Math.min(o,e),a>o)return null}return[e+a*s,t+a*c,e+o*s,t+o*c]}function Fl(e,t,n,r=1){let i=new ji;i.setPositions(e);let a=new Xi(i,new Oi({color:new k(t).getHex(),linewidth:n,transparent:r<1,opacity:r,depthWrite:!1}));return a.frustumCulled=!1,a}function Il(e){let t=(e.layers.find(e=>e.info.id===`ground`)?.meshes??[]).filter(e=>e.isMesh);return t.find(e=>/terrain/i.test(e.name))??t.sort((e,t)=>t.geometry.attributes.position.count-e.geometry.attributes.position.count)[0]??null}function Ll(e,t){let n=e.geometry.attributes.position,r=[[],[],[],[]],i=.05;for(let e=0;e<n.count;e++){let a=n.getX(e),o=n.getY(e),s=n.getZ(e);Math.abs(s+t)<i&&r[0].push([a,o]),Math.abs(a-t)<i&&r[1].push([s,o]),Math.abs(s-t)<i&&r[2].push([a,o]),Math.abs(a+t)<i&&r[3].push([s,o])}return r.map((e,n)=>{e.sort((e,t)=>e[0]-t[0]);let r=[];for(let[i,a]of e)n===0?r.push(i,a,-t):n===1?r.push(t,a,i):n===2?r.push(i,a,t):r.push(-t,a,i);return r})}function Rl(e,t){let n=t.frame.size_m/2,r=new x;r.name=`flood`,r.visible=!1;let i=new x,a=new x,o=new x;r.add(a,i,o);let s=[],l=n+t.frame.margin_m,u=new pe([new V(-l,-l),new V(l,-l),new V(l,l),new V(-l,l)]);u.holes.push(new P([new V(-n,-n),new V(-n,n),new V(n,n),new V(n,-n)]));let d=new ee(u);d.rotateX(Math.PI/2);let f=new c({color:Al,transparent:!0,opacity:.82,depthWrite:!1,side:2}),p=new R(d,f);p.position.y=-.06,p.renderOrder=1,a.add(p);let m=Fl([-l,0,-l,l,0,-l,l,0,-l,l,0,l,l,0,l,-l,0,l,-l,0,l,-l,0,-l],`#cfc9de`,1);m.renderOrder=2,a.add(m),s.push(d,f,m.geometry,m.material);for(let e of[...an].reverse()){let n=t.classes[e];if(!n)continue;let r=Fn[e];for(let[e,t]of[[n.outside,a],[n.inside,i]]){if(!e||!e.idx.length)continue;let n=new Le;n.setAttribute(`position`,new B(e.pos,3)),n.setIndex(e.idx);let i=jl(r.fill,r.opacity,!!r.hatch),a=new R(n,i);a.renderOrder=2,a.frustumCulled=!1,t.add(a),s.push(n,i)}let o=(n.lines??[]).filter(e=>e.length>=3&&e[1]!==0),c=(n.lines??[]).filter(e=>e.length>=3&&e[1]===0);for(let[t,n]of[[o,i],[c,a]]){if(!t.length)continue;let i=Fl(Nl(t),r.line,e===`x02`?1.6:1.4,.9);i.renderOrder=3,n.add(i),s.push(i.geometry,i.material)}}let h=[];for(let e of t.bfe)for(let t=0;t+3<e.line.length;t+=2){let n=Pl(e.line[t],e.line[t+1],e.line[t+2],e.line[t+3],l);n&&h.push(n[0],.08,n[1],n[2],.08,n[3])}if(h.length){let e=Fl(h,`#0f2f6b`,1.5,.9);e.renderOrder=3,a.add(e),s.push(e.geometry,e.material)}let g=Ml(),_=Il(e),v=null,y=new Float32Array,b=new Float32Array;if(_){let e=_.geometry.attributes.position;v=new Le,v.setAttribute(`position`,e.clone()),_.geometry.index&&v.setIndex(_.geometry.index.clone()),y=new Float32Array(e.count),b=new Float32Array(e.count*2);for(let t=0;t<e.count;t++)y[t]=e.getY(t),b[2*t]=e.getX(t),b[2*t+1]=e.getZ(t);v.setAttribute(`aSurf`,new j(new Float32Array(e.count).fill(-1e4),1)),s.push(v);let t=new R(v,g);t.frustumCulled=!1,t.renderOrder=4,t.raycast=()=>{},o.add(t)}s.push(g);let S=null,C=new Float32Array,w=new Float32Array;if(_){let e=Ll(_,n),t=[],r=[],i=[],a=[];for(let n of e){let e=n.length/3,o=t.length/3;for(let s=0;s<e;s++){let[e,c,l]=[n[3*s],n[3*s+1],n[3*s+2]];if(t.push(e,c,l,e,c,l),i.push(c),a.push(e,l),s>0){let e=o+2*(s-1),t=o+2*s;r.push(e,t,e+1,t,t+1,e+1)}}}if(r.length){let e=new Le;e.setAttribute(`position`,new B(t,3)),e.setIndex(r);let n=new c({color:new k(kn.deep),transparent:!0,opacity:.55,depthWrite:!1,side:2});S=new R(e,n),S.frustumCulled=!1,S.renderOrder=4,o.add(S),C=new Float32Array(i),w=new Float32Array(a),s.push(e,n)}}let T=Fl([0,0,0,0,0,0],Wt,2.4,.98);return T.renderOrder=6,T.visible=!1,r.add(T),s.push(T.material,{dispose:()=>T.geometry.dispose()}),{root:r,zones:i,map:a,water:o,waterMat:g,waterGeo:v,vertY:y,vertXZ:b,walls:S,wallBase:C,wallXZ:w,rings:T,ringsOn:!1,dispose:()=>s.forEach(e=>e.dispose())}}function zl(e,t,n,r,i){let a=t.frame.ground_min_m,o=i.level-a,s=n&&r?_t(i,n,r).surf:null,c=(e,t,n)=>{if(!s||!r)return o;let i=Rt(r,e,t),c=i<0?NaN:s[i];return Number.isNaN(c)?n:Math.max(n-.5,c-a)};if(e.waterGeo){let t=e.waterGeo.attributes.aSurf,n=t.array;for(let t=0;t<n.length;t++)n[t]=c(e.vertXZ[2*t],e.vertXZ[2*t+1],e.vertY[t]);t.needsUpdate=!0}if(e.walls){let t=e.walls.geometry.attributes.position;for(let n=0;n<e.wallBase.length;n++)t.setY(2*n+1,Math.max(e.wallBase[n],c(e.wallXZ[2*n],e.wallXZ[2*n+1],e.wallBase[n])));t.needsUpdate=!0}}function Bl({model:e}){let t=W(e=>e.tool),n=yt(e=>e.data),r=e.layers.find(e=>e.info.id===`ground`)??e.layers[0];(0,Y.useEffect)(()=>{yt.getState().set({names:e.buildings})},[e]),(0,Y.useEffect)(()=>{t===`flood`&&(ht(e.ref.base),jn(e.ref.base))},[t,e]);let i=(0,Y.useMemo)(()=>n&&n.site===e.ref.info.site?Rl(e,n):null,[e,n]);(0,Y.useEffect)(()=>{if(i)return r.group.add(i.root),()=>{r.group.remove(i.root),i.dispose()}},[i,r]),(0,Y.useEffect)(()=>{if(!i||!n)return;let e=new Map(n.buildings.map(e=>[e.i,e])),t=``,r=()=>{let r=yt.getState(),a=Mt(r),o=(a?a.mode===`bathtub`||!r.hand||!r.grid?Jt(n,a.level):Nn(a,r.hand,r.grid):[]).map(([e])=>e).sort((e,t)=>e-t),s=o.join(`,`);if(s===t)return;t=s;let c=[];for(let t of o){let n=e.get(t);n&&c.push(...Nl(n.ring))}if(i.ringsOn=c.length>0,!c.length)return;let l=new ji;l.setPositions(c),i.rings.geometry.dispose(),i.rings.geometry=l};return r(),yt.subscribe(r)},[i,n]);let a=(0,Y.useRef)(``);(0,Y.useEffect)(()=>{a.current=``},[i]);let[o,s]=(0,Y.useState)(!1),[c,l]=(0,Y.useState)(!1);Ae(()=>{if(!i||!n)return;let e=W.getState(),t=yt.getState(),r=e.tool===`flood`&&e.mode===`model`&&e.modelIn>.5&&!e.real;if(i.root.visible=r,r!==o&&s(r),!r)return;i.zones.visible=t.zones;let u=t.zones&&e.explode<.05;i.map.visible=u,u!==c&&l(u);let d=Mt(t);if(i.water.visible=t.water&&d!=null,!d)return;let f=Bt(d);f!==a.current&&(a.current=f,zl(i,n,d.mode===`bathtub`?null:t.hand,d.mode===`bathtub`?null:t.grid,d)),i.rings.visible=i.ringsOn&&t.water});let u=(0,Y.useMemo)(()=>{if(!n)return[];let e=n.frame.size_m/2+n.frame.margin_m,t=[],r=new Set;for(let i of n.bfe){let n=[];for(let t=0;t+3<i.line.length;t+=2){let r=Pl(i.line[t],i.line[t+1],i.line[t+2],i.line[t+3],e);r&&n.push([(r[0]+r[2])/2,(r[1]+r[3])/2])}if(!n.length)continue;let[a,o]=n[Math.floor(n.length/2)],s=`${i.elev_ft}-${Math.round(a/60)}-${Math.round(o/60)}`;r.has(s)||(r.add(s),t.push({key:s,at:[a,.5,o],text:`1% BFE ${(i.elev_m*nn).toFixed(1)} ft`}))}return t},[n]);return!i||!o||!c||!u.length?null:Ve((0,$.jsx)($.Fragment,{children:u.map(e=>(0,$.jsx)(_e,{position:e.at,center:!0,zIndexRange:[12,0],style:{pointerEvents:`none`},children:(0,$.jsx)(`span`,{style:{display:`inline-block`,padding:`1px 6px`,borderRadius:999,background:`rgb(255 255 255 / 0.9)`,boxShadow:`0 0 0 1px #bfdbfe`,color:`#1e3a8a`,font:`600 10.5px/1.5 'DM Sans', system-ui, sans-serif`,whiteSpace:`nowrap`},children:e.text})},e.key))}),i.root)}async function Vl(e,t){let n=await wn(e.ref.base);if(!n)return null;let r=await os(),i=fn.getState(),a=Xt({...i,data:n},n.point.lat,n.point.lon);if(!a)return null;let o=await r.hoursAt(a.sunDate,!1,t.x,t.z);if(!o)return null;let s=o.job.dayLength>0?Math.min(1,o.hours/o.job.dayLength):0,c=en(a,s),l=a.days.length,u=Math.min(i.days,l),d=a.storm,f=[d?{label:`Storm`,value:vn(a.depthCm),note:`${a.label}, observed at PHL (NOAA GHCN-Daily)`}:{label:`Storm`,value:vn(a.depthCm),note:`illustrative size, typical late-January weather (1991–2020 normals)`},{label:`Lies for`,value:a.waterMm>0?Dn(c,l):`–`,note:`until it melts here`,modelled:!0},{label:`Storm-day sun`,value:ln(o.hours,15),note:`direct, on ${dn(a.sunDate,!!d)} (bare trees)`,modelled:!0}];if(a.waterMm>0){let e=bn(a,u,s),t=u>0?a.days[Math.max(0,Math.ceil(u)-1)]?.date:null;f.push({label:`Day ${Math.round(u)}`,value:e<=0?`Melted`:`${Math.round(e*100)}% of the snow left`,note:t?`after the storm (${dn(t,!!d)})`:`the storm has just ended`,modelled:!0})}return d&&d.observed_clear_day!=null&&f.push({label:`At the airport`,value:`gone by the morning of day ${d.observed_clear_day}`,note:`observed snow depth at PHL (open ground)${d.later_snow_day!=null&&d.later_snow_day<=d.observed_clear_day?`; more snow fell on day ${d.later_snow_day}`:``}`}),{title:`Snow`,rows:f,source:d?`Weather observed: NOAA GHCN-Daily (PHL), NASA POWER sky. Melt modelled from the spot's sun (2024 lidar model), not a forecast. Method: snow melt (awaiting approval).`:`Weather: NOAA 1991–2020 normals (PHL), NASA POWER average sky. Melt modelled from the spot's sun (2024 lidar model), not a forecast. Method: snow melt (awaiting approval).`}}var Hl=11,Ul=16,Wl=[{id:`sun`,title:`Sun and shadow`,at:xc},{id:`snow`,title:`Snow`,at:Vl},{id:`flood`,title:`Flood`,at:mn}];function Gl({model:e}){let{gl:t,camera:n,size:r}=me(),i=e.layers.find(e=>e.info.id===`ground`)??e.layers[0],a=(0,Y.useMemo)(()=>{let e=new x;e.name=`probe`;let t=(e,t)=>new c({color:e,transparent:!0,opacity:t,depthTest:!1,depthWrite:!1,side:2,toneMapped:!1}),n=new R(new Ze(.74,1,64),t(8141549,1)),r=new R(new Ze(1,1.32,64),t(0xffffff,.9)),i=new R(new Fe(.74,64),t(9133302,.22)),a=new R(new Fe(.16,24),t(7153881,1)),o=new R(new Ze(.9,1,64),t(8141549,.5));return[r,i,n,a,o].forEach((t,n)=>{t.rotation.x=-Math.PI/2,t.renderOrder=30+n,t.frustumCulled=!1,e.add(t)}),e.visible=!1,{g:e,pulse:o}},[]);(0,Y.useEffect)(()=>(i.group.add(a.g),()=>{i.group.remove(a.g),a.g.traverse(e=>{let t=e;t.isMesh&&(t.geometry.dispose(),t.material.dispose())})}),[i,a]);let o=(0,Y.useMemo)(()=>{let e=document.createElement(`div`);return e.className=`probe-layer`,e},[]),s=(0,Y.useRef)(null);(0,Y.useEffect)(()=>{let n=t.domElement.parentElement;if(!n)return;n.appendChild(o);let r=(0,Mo.createRoot)(o);r.render((0,$.jsx)(Kl,{model:e,onCard:e=>s.current=e}));let i=e=>e.stopPropagation(),a=[`pointerdown`,`pointerup`,`wheel`,`dblclick`,`contextmenu`];for(let e of a)o.addEventListener(e,i);return()=>{for(let e of a)o.removeEventListener(e,i);o.remove(),setTimeout(()=>r.unmount(),0)}},[t,o,e]),(0,Y.useEffect)(()=>{let e=e=>{e.key===`Escape`&&W.getState().probe&&W.getState().set({probe:null})};return addEventListener(`keydown`,e),()=>removeEventListener(`keydown`,e)},[]);let l=(0,Y.useMemo)(()=>new H,[]),u=(0,Y.useRef)(0);return Ae((e,t)=>{let c=W.getState(),d=c.probe,f=!!d&&c.mode===`model`&&c.modelIn>.999&&i.group.visible&&!c.real;if(a.g.visible=f,o.classList.toggle(`on`,f),!f||!d)return;a.g.position.set(d.x,d.y+.3,d.z),a.g.getWorldPosition(l);let p=n.isOrthographicCamera?1/Math.max(1e-6,n.zoom):n.position.distanceTo(l)*.0015;a.g.scale.setScalar(Hl*p),u.current=(u.current+Math.min(t,.1))%1.8;let m=Ln?0:u.current/1.8;a.pulse.scale.setScalar(1+m*1.3),a.pulse.material.opacity=Ln?0:.55*(1-m),l.project(n);let h=(l.x+1)/2*r.width,g=(1-l.y)/2*r.height,_=s.current;if(!_)return;let v=_.offsetWidth,y=_.offsetHeight,b=h+Ul+v<r.width-8||h<r.width/2?h+Ul:h-Ul-v,x=Math.min(Math.max(8,g-Math.min(44,y/2)),Math.max(8,r.height-y-8));_.style.transform=`translate(${b.toFixed(1)}px, ${x.toFixed(1)}px)`}),null}function Kl({model:e,onCard:t}){let n=W(e=>e.probe),r=W(e=>e.tool),i=Vt(e=>e.geo),a=Vt(e=>`${e.date}|${Math.round(e.minutes/5)}|${e.trees}`),o=fn(e=>`${e.scenario}|${e.depth}|${e.days}|${e.status}`),s=yt(e=>`${e.level}|${e.mode}|${e.river}|${e.stage[e.river]??``}|${e.rain}|${e.handStatus}`),[c,l]=(0,Y.useState)({}),[u,d]=(0,Y.useState)({}),f=(0,Y.useRef)(null);(0,Y.useEffect)(()=>{if(!n)return;let t=f.current!==n;f.current=n,t&&l({sun:`wait`,snow:`wait`,flood:`wait`});let r=!0,i=setTimeout(()=>{for(let t of Wl)t.at(e,n).then(e=>r&&l(n=>({...n,[t.id]:e}))).catch(e=>{console.warn(`probe ${t.id}:`,e),r&&l(e=>({...e,[t.id]:`error`}))})},t?0:150);return()=>{r=!1,clearTimeout(i)}},[n,e,a,o,s,r]);let p=(0,Y.useRef)(null);if((0,Y.useLayoutEffect)(()=>(t(p.current),()=>t(null))),!n)return null;let m=[...Wl].sort((e,t)=>e.id===r?-1:+(t.id===r)),h=i?i.lat-n.z/111320:null,g=i&&h!=null?i.lon+n.x/(111320*Math.cos(h*Math.PI/180)):null;return(0,$.jsxs)(`section`,{ref:p,className:`probe-card`,role:`dialog`,"aria-label":`This spot`,children:[(0,$.jsxs)(`div`,{className:`probe-head`,children:[(0,$.jsxs)(`div`,{children:[(0,$.jsx)(`p`,{className:`probe-kicker`,children:`Probe`}),(0,$.jsx)(`h2`,{children:`This spot`}),h!=null&&g!=null&&(0,$.jsxs)(`p`,{className:`probe-where`,children:[h.toFixed(5),`° N, `,Math.abs(g).toFixed(5),`° W`]})]}),(0,$.jsx)(`button`,{type:`button`,className:`close small`,onClick:()=>W.getState().set({probe:null}),"aria-label":`Close (Esc)`,title:`Close (Esc)`,children:(0,$.jsx)(`svg`,{viewBox:`0 0 20 20`,"aria-hidden":`true`,children:(0,$.jsx)(`path`,{d:`M5 5l10 10M15 5 5 15`})})})]}),m.map(e=>{let t=c[e.id];if(t==null)return null;let n=u[e.id]??e.id===(r===`none`?`sun`:r),i=()=>d(t=>({...t,[e.id]:!n})),a=t!==`wait`&&t!==`error`,o=a?t.rows.find(e=>e.modelled)??t.rows[0]:null,s=(0,$.jsxs)(`button`,{type:`button`,className:`probe-sec-head`,"aria-expanded":n,onClick:i,children:[(0,$.jsx)(`span`,{className:`probe-sec-title`,children:a?t.title:e.title}),a&&t.rows.some(e=>e.modelled)&&(0,$.jsx)(`span`,{className:`probe-tag`,children:`modelled`}),!n&&o&&(0,$.jsx)(`span`,{className:`probe-peek`,children:o.value}),(0,$.jsx)(`svg`,{viewBox:`0 0 20 20`,"aria-hidden":`true`,className:`probe-chev`,children:(0,$.jsx)(`path`,{d:`m6 8 4 4 4-4`})})]});return a?(0,$.jsxs)(`div`,{className:`probe-sec`+(n?` open`:``),children:[s,n&&(0,$.jsxs)($.Fragment,{children:[(0,$.jsx)(`dl`,{children:t.rows.map((e,t)=>(0,$.jsxs)(`div`,{children:[(0,$.jsx)(`dt`,{children:e.label}),(0,$.jsxs)(`dd`,{children:[e.value,e.note&&(0,$.jsx)(`small`,{children:e.note})]})]},`${e.label}-${t}`))}),t.source&&(0,$.jsx)(`p`,{className:`probe-src`,children:t.source})]})]},e.id):(0,$.jsxs)(`div`,{className:`probe-sec`,children:[s,n&&(0,$.jsx)(`p`,{className:`probe-wait`,children:t===`wait`?(0,$.jsxs)($.Fragment,{children:[(0,$.jsx)(`span`,{className:`ring spin`,"aria-hidden":`true`}),` Working it out`]}):`Could not be worked out here.`})]},e.id)})]})}var ql=`
uniform float uSquash;
uniform float uExplode;
float axonSquash(float y) { return uSquash > 0.0 && y > 0.0 ? mix(y, uSquash * log(1.0 + y / uSquash), uExplode) : y; }
varying vec3 vModelPos;
`,Jl=`
vec4 mvPosition = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
vModelPos = mvPosition.xyz;
#ifdef AXON_SQUASH
  mvPosition.y = axonSquash(mvPosition.y);
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;
`,Yl=`
#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
  vec4 worldPosition = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    worldPosition = instanceMatrix * worldPosition;
  #endif
  #ifdef AXON_SQUASH
    worldPosition.y = axonSquash(worldPosition.y);
  #endif
  worldPosition = modelMatrix * worldPosition;
#endif
`,Xl=`
uniform sampler2D uTex;
uniform sampler2D uHeight;
uniform float uSize;
uniform float uTexel;
uniform float uScale;
uniform float uMax;
uniform float uMin;
uniform float uMode;
uniform vec3 uRamp[5];
uniform float uWater;
uniform float uAir;
uniform float uSunK;
uniform float uDays;
uniform float uCover;
varying vec3 vModelPos;
vec3 rampAt(float t) {
  float x = clamp(t, 0.0, 1.0) * 4.0;
  int i = int(min(floor(x), 3.0));
  return mix(uRamp[i], uRamp[i + 1], x - float(i));
}
// the map cell that holds this fragment's surface (this cell, or one beside it at an edge); false: not the top
bool topUv(out vec2 uv) {
  uv = vec2(vModelPos.x / uSize + 0.5, 0.5 - vModelPos.z / uSize);
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return false;
#ifdef AXON_TOP
  vec4 h = texture2D(uHeight, uv);
  if (h.a > 0.5 && abs(h.r - vModelPos.y) < 1.2) return true;
  vec2 o[4] = vec2[4](vec2(1.0, 0.0), vec2(-1.0, 0.0), vec2(0.0, 1.0), vec2(0.0, -1.0));
  for (int i = 0; i < 4; i++) {
    vec2 q = uv + o[i] * uTexel;
    vec4 hn = texture2D(uHeight, q);
    if (hn.a > 0.5 && abs(hn.r - vModelPos.y) < 1.2) { uv = q; return true; }
  }
  return false;
#else
  return true;
#endif
}
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
// days for the snow here to melt, from the winter day's hours of sun (snowStore.ts: daysToMelt)
float meltDays(float sunHours) { return uWater / (uAir + uSunK * sunHours); }
`,Zl=`
#include <color_fragment>
{
  vec3 fn = normalize(cross(dFdx(vModelPos), dFdy(vModelPos)));
  vec2 uv;
  if (fn.y < 0.55 || !topUv(uv)) discard;
  float hrs = texture2D(uTex, uv).r * uScale;
  float v = uMode < 0.5 ? hrs : meltDays(hrs);
  diffuseColor.rgb = rampAt((v - uMin) / max(uMax - uMin, 1e-3));
}`,Ql=`
#include <color_fragment>
{
  vec3 fn = normalize(cross(dFdx(vModelPos), dFdy(vModelPos)));
  float up = smoothstep(0.45, 0.8, fn.y);
  if (up <= 0.0) discard;
  float n = vnoise(vModelPos.xz * 0.45) * 0.65 + vnoise(vModelPos.xz * 1.7) * 0.35;
#ifdef AXON_TREE
  // crowns hold a little snow, for a day or so
  float left = uCover * (1.0 - smoothstep(0.5, 2.0, uDays));
  float a = 0.6 * smoothstep(n - 0.1, n + 0.1, left * 0.9);
#else
  vec2 uv;
  if (!topUv(uv)) discard;
  float days = meltDays(texture2D(uTex, uv).r * uScale);
  float left = uCover * (1.0 - uDays / max(days, 1e-3));
  float a = smoothstep(n - 0.08, n + 0.08, left * 1.3);
#endif
  a *= up;
  if (a < 0.02) discard;
  // a cool white that reads against the clay: bright where it lies deep, bluish where it thins out
  diffuseColor.rgb = mix(vec3(0.74, 0.83, 0.96), vec3(0.97, 0.985, 1.0), smoothstep(0.1, 0.7, a));
  diffuseColor.a = a;
  vSnow = a;
}`,$l=class{meshes=[];uniforms={uTex:{value:null},uHeight:{value:null},uSize:{value:1},uTexel:{value:1/zo},uScale:{value:1},uMin:{value:0},uMax:{value:1},uMode:{value:0},uRamp:{value:En.map(e=>new k(e))},uWater:{value:15},uAir:{value:1},uSunK:{value:0},uDays:{value:0},uCover:{value:1}};mats=[];shown=!1;constructor(e,t){this.uniforms.uSize.value=e.ref.info.size_m;let n={uSquash:e.feature.uSquash,uExplode:e.feature.uExplode},r=[],i=e.layers.find(e=>e.info.id===`ground`),a=e.layers.find(e=>e.kind===`feature`),o=e.layers.find(e=>e.info.id===`trees`);i&&r.push([`ground`,i.meshes,null]),a&&r.push([`building`,e.features,a.clip]),o&&t===`snow`&&r.push([`tree`,o.meshes,o.clip]);for(let[e,s,c]of r){let r=e===`ground`?i:e===`building`?a:o,l=this.material(t,e,c,n);for(let n of s){if(!n.isMesh||!n.geometry?.attributes.position)continue;let i;if(n.isInstancedMesh){let e=n,t=new nt(e.geometry,l,e.count);t.instanceMatrix=e.instanceMatrix,i=t}else i=new R(n.geometry,l);i.name=`overlay-${t}-${e}`,i.frustumCulled=!1,i.renderOrder=3,i.receiveShadow=t===`snow`,i.castShadow=!1,i.visible=!1,i.matrixAutoUpdate=!1,r.group.add(i),this.meshes.push(i)}}}material(e,t,n,r){let i={transparent:!0,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-2,polygonOffsetUnits:-4,clippingPlanes:n?[n]:[]},a=e===`ramp`?new c({...i,color:`#ffffff`,opacity:.92,toneMapped:!1}):new f({...i,color:`#ffffff`,roughness:.92,metalness:0,flatShading:!0});a.clipShadows=!0,a.defines={...t===`ground`?{}:{AXON_SQUASH:``},...t===`tree`?{AXON_TREE:``}:{AXON_TOP:``}};let o=this.uniforms;return a.onBeforeCompile=t=>{Object.assign(t.uniforms,o,r),t.vertexShader=t.vertexShader.replace(`#include <common>`,`#include <common>\n${ql}`).replace(`#include <project_vertex>`,Jl).replace(`#include <worldpos_vertex>`,Yl),t.fragmentShader=t.fragmentShader.replace(`#include <common>`,`#include <common>\n${Xl}\nfloat vSnow = 0.0;`).replace(`#include <color_fragment>`,e===`ramp`?Zl:Ql),e===`snow`&&(t.fragmentShader=t.fragmentShader.replace(`#include <emissivemap_fragment>`,`#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * 0.16 * vSnow;`))},a.customProgramCacheKey=()=>`axon-overlay-${e}-${t}`,this.mats.push(a),a}show(e){if(e!==this.shown){this.shown=e;for(let t of this.meshes)t.visible=e}}dispose(){for(let e of this.meshes)e.removeFromParent();for(let e of this.mats)e.dispose();this.meshes.length=0}};function eu({model:e}){let t=(0,Y.useMemo)(()=>new $l(e,`snow`),[e]),n=(0,Y.useMemo)(()=>{let t=new $l(e,`ramp`);return t.uniforms.uRamp.value=_n.map(e=>new k(e)),t.uniforms.uMode.value=1,t},[e]);(0,Y.useEffect)(()=>()=>{t.dispose(),n.dispose()},[t,n]);let r=W(e=>e.tool);return(0,Y.useEffect)(()=>{r===`snow`&&wn(e.ref.base)},[r,e]),Ae(()=>{let e=W.getState(),r=fn.getState(),i=e.tool===`snow`&&e.mode===`model`&&r.data?Xt(r,r.data.point.lat,r.data.point.lon):null,a=as(),o=a&&i?a.hours(i.sunDate,!1,!0):null,s=!!o&&!!a&&!!i&&o.ready&&e.modelIn>.999&&i.waterMm>0;if(s){let e=Qt(i,r.days,o.dayLength),s=i.days.length,c=en(i,0)??s,l=Math.min(c,en(i,1)??s);for(let e of[t,n]){let t=e.uniforms;t.uTex.value=o.rt.texture,t.uHeight.value=a.height().texture,t.uScale.value=o.stepHours,t.uWater.value=i.waterMm,t.uCover.value=Math.min(1,.35+i.depthCm/12)}let u=Math.max(0,r.days);t.uniforms.uDays.value=u,t.uniforms.uAir.value=u>0?e.air/u:1e-6,t.uniforms.uSunK.value=u>0?e.sunK/u:0,n.uniforms.uAir.value=i.waterMm/Math.max(c,.001),n.uniforms.uSunK.value=Math.max(0,i.waterMm/Math.max(l,.001)-i.waterMm/Math.max(c,.001))/Math.max(o.dayLength,.001),n.uniforms.uDays.value=r.days,n.uniforms.uMin.value=l,n.uniforms.uMax.value=c}t.show(s&&r.view===`cover`),n.show(s&&r.view===`melt`)}),null}var tu=14,nu=24,ru=En.map(e=>new k(e)),iu=Cn.map(e=>new k(e)),au=0;function ou({model:e}){let{gl:t}=me();(0,Y.useEffect)(()=>zt(e.ref.info),[e]);let n=(0,Y.useMemo)(()=>new ts(t,e),[t,e]);(0,Y.useEffect)(()=>(is(n),n.settled.then(()=>{let e=n.solarData,t=n.canopy,r=e?e.source.months_selected.map(e=>e.year):[];vt.setState({solar:e?{ghi:e.monthly_kwh.ghi,dhi:e.monthly_kwh.dhi,annualGhi:e.annual_kwh.ghi,dataset:e.source.dataset,credit:e.source.credit,years:`${Math.min(...r)}–${Math.max(...r)}`}:null,canopy:t?{area:Number(t.info.stats.canopy_m2??0),share:Number(t.info.stats.canopy_share??0),extent:`2018 City / UVM land cover and NAIP 2022`,height:`USGS 3DEP lidar, winter 2024–25`}:null})}),()=>{is(null),n.dispose()}),[n]);let r=(0,Y.useMemo)(()=>{let t=new $l(e,`ramp`);return t.uniforms.uRamp.value=ru,t.uniforms.uMode.value=0,t},[e]);return(0,Y.useEffect)(()=>()=>r.dispose(),[r]),Ae((e,t)=>{n.tick();let i=W.getState(),a=Vt.getState();if(a.playing&&a.geo){if(i.tool!==`sun`||i.mode!==`model`)a.set({playing:!1});else if(a.playMode===`year`){let[e]=Dt(a.date),n=Yt(e),r=In(a.date);Math.floor(au)!==r&&(au=r),au+=Math.min(t,.1)*n/(Ln?48:nu),au>=n?a.set({date:An(e,n),playing:!1}):Math.floor(au)!==r&&a.set({date:An(e,Math.floor(au))})}else{let{lo:e,hi:n}=Gt(xt(a.date,a.geo)),r=n-e,i=a.minutes+Math.min(t,.1)*r/(Ln?28:tu);i>=n?a.set({minutes:n,playing:!1}):a.set({minutes:i})}}let o=i.tool===`sun`&&i.mode===`model`,s=r.uniforms,c=!1;if(o&&a.view===`hours`){let e=n.hours(a.date,a.trees,!0);c=!!e&&e.ready&&i.modelIn>.999,c&&e&&(s.uTex.value=e.rt.texture,s.uHeight.value=n.height().texture,s.uScale.value=e.stepHours,s.uMin.value=0,s.uMax.value=Math.max(.25,e.dayLength),s.uRamp.value=ru)}else if(o&&a.view===`solar`){let e=n.solar(a.trees,!0);if(c=!!e&&e.ready&&i.modelIn>.999,c&&e){let t=n.combine(e,a.solarMonth);s.uTex.value=e.out.texture,s.uHeight.value=n.height().texture,s.uScale.value=1,s.uMin.value=0,s.uMax.value=Math.max(1,t),s.uRamp.value=iu}}r.show(c)}),null}function su({model:e,size:t}){return(0,$.jsxs)($.Fragment,{children:[(0,$.jsx)(ou,{model:e,size:t}),(0,$.jsx)(eu,{model:e,size:t}),(0,$.jsx)(Bl,{model:e,size:t}),(0,$.jsx)(Gl,{model:e,size:t}),(0,$.jsx)(qc,{model:e,size:t}),(0,$.jsx)(sc,{model:e,size:t}),(0,$.jsx)(Tl,{model:e,size:t})]})}var cu=18,lu=new H(-500,900,-350).normalize(),uu=new k(1,.97,.92),du=new k(1,1,1),fu=(e,t,n)=>Math.min(1,Math.max(0,(e-t)/(n-t))),pu=0;function mu(){pu++,hn()}function hu({model:e,size:t}){let{gl:n,camera:r,scene:i}=me(),a=(0,Y.useMemo)(()=>{let n=new x;n.name=`model`,n.position.set(t/2,0,t/2);for(let t of e.layers)n.add(t.group);return n.visible=!1,n},[e,t]),o=Lt?2048:4096,s=(0,Y.useMemo)(()=>{let e=new dt(`#ffffff`,0);return e.castShadow=!0,e.shadow.mapSize.set(o,o),e.shadow.bias=-3e-4,e.shadow.normalBias=.4,e.shadow.radius=2.5,e},[o]),c=(0,Y.useMemo)(()=>{let n=.78*t+.3*e.top;return{l:-n,r:n,b:-n,t:n}},[t,e]),l=(0,Y.useMemo)(()=>new ra,[]);(0,Y.useEffect)(()=>{let n=s.shadow.camera;n.left=c.l,n.right=c.r,n.bottom=c.b,n.top=c.t,n.near=10,n.far=8e3,n.updateProjectionMatrix(),l.reset(),s.target.position.set(t/2,e.top*.35,t/2),s.position.copy(s.target.position).addScaledVector(lu,3e3),s.target.updateMatrixWorld()},[s,e,t,c,l]),(0,Y.useEffect)(()=>{n.compileAsync(a,r,i).catch(()=>{})},[n,a,r,i]),(0,Y.useEffect)(()=>{let e=setTimeout(()=>void On(),3e3);return()=>clearTimeout(e)},[e]),(0,Y.useEffect)(()=>(n.shadowMap.autoUpdate=!1,n.shadowMap.needsUpdate=!0,()=>{n.shadowMap.autoUpdate=!0}),[n]),(0,Y.useEffect)(()=>{let t=e.feature,n=(n,r)=>{let i=t.uFeatA.value.image.data,a=t.uFeatB.value.image.data,o=t.uFeatMix.value;for(let e=0;e<i.length;e++)(e&3)!=3&&(i[e]+=(a[e]-i[e])*o);sn(e.buildings,n,e.stats,a),t.uFeatA.value.needsUpdate=t.uFeatB.value.needsUpdate=!0,t.uFeatMix.value=r||Ln?1:0},r=W.getState().colorBy;return r!==`clay`&&n(r,!0),W.subscribe(e=>{e.colorBy!==r&&(r=e.colorBy,n(r,e.modelIn<.01))})},[e]);let u=(0,Y.useRef)(null),d=(0,Y.useMemo)(()=>new C(new k(`#cfd6de`),2e3,12e3),[]),f=(0,Y.useRef)(0),p=(0,Y.useMemo)(()=>{let t=t=>e.layers.find(e=>e.info.id===t),n=(e,t,n)=>{`axonDraw`in e.userData||(e.userData.axonDraw=e.material,e.userData.axonDrawDepth=e.customDepthMaterial),e.material=t,n&&(e.customDepthMaterial=n)},r=e=>{for(let t of e.buildings)`axonDrawGeometry`in t.mesh.userData||(t.mesh.userData.axonDrawGeometry=t.mesh.geometry),t.mesh.geometry=t.geometry,n(t.mesh,t.material);let r=t(`ground`);for(let t of r?.meshes??[]){let i=e.groundMaterial(t);i&&(n(t,i),r.fades.includes(i)||r.fades.push(i))}let i=t(`trees`),o=i?e.realTrees(i.meshes):null;for(let t of i?.meshes??[]){let r=e.treeMaterial(t);r&&(n(t,r.material,r.depth),t.userData.axonCast=t.castShadow,t.castShadow=!1)}o&&i&&o.group.parent!==i.group&&i.group.add(o.group),f.current=a()},i=()=>{for(let t of e.layers)for(let e of t.meshes)`axonDraw`in e.userData&&(e.material=e.userData.axonDraw,e.customDepthMaterial=e.userData.axonDrawDepth,`axonDrawGeometry`in e.userData&&(e.geometry=e.userData.axonDrawGeometry),`axonCast`in e.userData&&(e.castShadow=e.userData.axonCast),delete e.userData.axonCast,delete e.userData.axonDraw,delete e.userData.axonDrawDepth,delete e.userData.axonDrawGeometry);e.layers.find(e=>e.info.id===`trees`)?.group.getObjectByName(`real-trees`)?.removeFromParent(),f.current=0},a=()=>e.layers.reduce((e,t)=>e+t.meshes.length,0);return{on:r,off:i,count:a}},[e]);(0,Y.useEffect)(()=>{let t=!0,a=!1,o=async t=>{if(a)return;a=!0;let o=new x,s=(e,t)=>{let n=new R(e,t);n.frustumCulled=!1,o.add(n)};for(let e of t.buildings)s(e.geometry,e.material);for(let n of e.layers)for(let e of n.meshes){let r=n.info.id===`ground`?t.groundMaterial(e):null;r&&s(e.geometry,r)}let c=t.realTrees(e.layers.find(e=>e.info.id===`trees`)?.meshes??[]);for(let e of c?.group.children??[]){let t=new nt(e.geometry,e.material,1);t.frustumCulled=!1,o.add(t)}let l=[i.environment,i.fog];i.environment=t.env,i.fog=d;let u=Promise.resolve();try{u=n.compileAsync(o,r,i)}catch(e){console.warn(`real look: precompile`,e)}[i.environment,i.fog]=l,await u.catch(()=>{})},s=async r=>{if(r===`real`){let r=W.getState();u.current||r.set({lookBusy:!0});let a=await vo(e,n).catch(e=>(console.warn(`real look:`,e),null));if(!t)return;if(!a)return W.getState().set({look:`drawing`,lookBusy:!1});if(W.getState().look===`real`&&await o(a),!t||(W.getState().set({lookBusy:!1}),W.getState().look!==`real`))return;p.on(a),i.environment=a.env,i.fog=d,u.current=a}else p.off(),u.current&&(i.environment=null,i.fog=null),u.current=null;m.current.force=!0,hn()},c=W.getState().look;c===`real`&&s(c);let l=W.subscribe(e=>{e.look!==c&&(c=e.look,s(c))});return()=>{t=!1,l(),u.current&&s(`drawing`)}},[e,n,i,r,d,p]);let m=(0,Y.useRef)({force:!0,e:NaN,m:NaN,cut:NaN,vis:null,real:!1,sx:NaN,sy:NaN,sz:NaN,fit:null,fl:NaN,fb:NaN,fw:NaN,trees:-1,rev:-1}),h=(0,Y.useRef)({hi:null,lo:null,cur:`hi`}),g=e=>{let t=h.current;if(t.cur===e)return;t[t.cur]=s.shadow.map,s.shadow.map=t[e];let n=e===`hi`?o:o/2;s.shadow.mapSize.set(n,n),t.cur=e,l.reset(),m.current.force=!0};(0,Y.useEffect)(()=>()=>{let e=h.current;for(let t of[`hi`,`lo`])e[t]&&e[t]!==s.shadow.map&&e[t].dispose()},[s]);let _=(0,Y.useRef)(0),v=(0,Y.useMemo)(()=>[],[]),y=(0,Y.useRef)(null);(0,Y.useEffect)(()=>{let n=globalThis.requestIdleCallback,r=()=>void(y.current??=new Qi(e.features,t)),i=n?n(r,{timeout:5e3}):setTimeout(r,2e3);return()=>{let e=globalThis.cancelIdleCallback;e?e(i):clearTimeout(i)}},[e,t]);let b=(0,Y.useMemo)(()=>({corners:[0,1,2,3].map(()=>new V),centre:new V,dir:new H,c:new H,t:new H,t0:new H}),[]),S=(0,Y.useMemo)(()=>e.layers.findIndex(e=>e.info.id===`trees`),[e]),w=(0,Y.useRef)({mw:new Float32Array(16),pm:new Float32Array(16),e:NaN,valid:!1,seen:null,wanted:[],ppm:NaN}),T=()=>{let e=w.current,t=r.matrixWorld.elements,n=r.projectionMatrix.elements,i=!e.valid;for(let r=0;r<16&&!i;r++)i=t[r]!==e.mw[r]||n[r]!==e.pm[r];return i&&(e.mw.set(t),e.pm.set(n),e.valid=!0),i},E=()=>{let e=[],t=[a,i.getObjectByName(`model-frames`)].filter(Boolean);for(let n of t)n.traverse(t=>{t.visible||=(e.push(t),!0)});try{for(let e of t)n.compileAsync(e,r,i).catch(()=>{})}finally{for(let t of e)t.visible=!1}},D=(0,Y.useRef)(-1);return(0,Y.useEffect)(()=>xn(()=>{if(e.feature.uFeatMix.value<1)return!0;let t=e.layers.reduce((e,t)=>e+t.meshes.length,0);if(t!==D.current)return D.current=t,E(),!0;let n=u.current?.tiles;if(n){if(n.slots.some(e=>Math.abs(e.slot.z-e.target)>.001&&e.slot.x>=0))return!0;if(n.tiles){for(let e of n.tiles.values())if(e.loading)return!0}}return!1}),[e]),Ae((o,h)=>{let x=W.getState(),C=x.explode,E=x.modelIn;a.visible=E>.001,e.feature.uExplode.value=C,e.feature.uGrow.value=fu(E,.25,1),e.instance.uGrow.value=fu(E,.1,.75),e.feature.uFeatMix.value<1&&(e.feature.uFeatMix.value=Math.min(1,e.feature.uFeatMix.value+h/.5));let D=x.cut<.999&&E>.999,O=Wr(x.cut*e.featureTop,e.squash,C),k=e.layers;for(let t=0;t<k.length;t++){let n=k[t],r=n.off*C;n.group.position.y=r;let i=fu(E,t*.05,t*.05+.3)*(n.sheet?fu(C,.04,.3):1),a=!!u.current&&n.info.id===`parcels`;n.group.visible=!a&&x.modelVisible[t]!==!1&&(n.kind===`flat`?i>.001:E>.001);for(let e of n.fades)e.opacity=i,e.transparent=i<.999||e.userData.transparent===!0,e.depthWrite=i>.5;n.clip&&(n.clip.constant=D?r+O:1e6),n.kind===`feature`&&(e.ghostClip.constant=-(r+O))}for(let t of e.ghosts)t.visible=D;for(let t of e.caps)t.visible=D;let A=u.current,j=_c(),M=j?j.dir:A?A.sunDir:lu;if(s.position.copy(s.target.position).addScaledVector(M,3e3),s.intensity=(A?A.sunI:2.8)*E*(j?j.intensity:1),s.color.copy(A?uu:du),A&&j){Aa.transmittance(M,b.t),Aa.transmittance(A.sunDir,b.t0),b.t.divide(b.t0);let e=.2126*b.t.x+.7152*b.t.y+.0722*b.t.z;s.intensity*=e,s.color.setRGB(uu.r*b.t.x/e,uu.g*b.t.y/e,uu.b*b.t.z/e)}s.castShadow=E>.001;let N=!!j&&j.intensity<=.001,P=m.current,F=Math.abs(C-P.e)>5e-5||Math.abs(E-P.m)>5e-4&&E<.999||Math.abs(M.x-P.sx)+Math.abs(M.y-P.sy)+Math.abs(M.z-P.sz)>1e-4||D&&Math.abs(O-P.cut)>.005;g(F&&!Lt?`lo`:`hi`);let ee=s.shadow.mapSize.x,te=T(),I=w.current;if(A){p.count()!==f.current&&(p.on(A),P.force=!0);for(let e of A.buildings)Ao(e.material,D);let o=S>=0?k[S]:null,u=o?A.realTrees(o.meshes):null,m=r;if(u){for(let e of u.materials)Ao(e,D);let e=m.isOrthographicCamera?m.zoom*n.getPixelRatio():4;(te||C!==I.e||e!==I.ppm)&&u.update(r,o.group,e,C)&&_.current++,I.ppm=e;let t=j?Vt.getState().trees:`leaf`;u.setMode(t!==`bare`,t!==`off`)&&_.current++}let g=E>.001?A.env:null;i.environment!==g&&(i.environment=g);let w=E>.001?d:null;i.fog!==w&&(i.fog=w);let T=A.uniforms;T.uTint.value=x.colorBy===`clay`?0:1,T.uLive.value=+!!j,j&&A.needLift(),T.uDay.value=j?j.intensity:1,T.uNight.value=j?j.night:0,A.sky.update(M);let O=1;if(j){let e=s.intensity/Math.max(.001,E)*Math.max(0,M.y)+A.sky.irradiance;O=Math.min(4-1.17*j.night,Math.max(1,Math.sqrt(A.eFull/Math.max(.001,e)))),s.intensity*=O}T.uBounce.value=fo*s.intensity*Math.max(0,M.y)/Math.max(.001,E),T.uSunW.value.copy(M),i.environmentIntensity=O;let N=a.position,F=C<.002&&E>.999;if(F&&!y.current&&(y.current=new Qi(e.features,t)),te||C!==I.e){I.seen=F&&y.current?na(r,y.current,N,v):null,I.wanted=[];let e=m.isOrthographicCamera?m.zoom*n.getPixelRatio():0,t=I.seen;if(A.tiles&&t&&t.length&&e>0){let n=1/0,r=1/0,i=-1/0,a=-1/0;for(let e of t){let t=e.x-N.x,o=e.z-N.z;t<n&&(n=t),t>i&&(i=t),o<r&&(r=o),o>a&&(a=o)}b.corners[0].set(n-25,r-25),b.corners[1].set(i+25,r-25),b.corners[2].set(i+25,a+25),b.corners[3].set(n-25,a+25);let o=t[t.length>>1];b.centre.set(o.x-N.x,o.z-N.z),I.wanted=A.tiles.wanted(b.corners,b.centre,e)}}I.e=C;let L=I.seen;A.tiles&&A.tiles.update(I.wanted,h);let R=l.update(s,L&&L.length?L:null,c,ee),ne=l.texel;s.shadow.radius=Math.min(4,Math.max(1.5,.3/ne)),s.shadow.normalBias=Math.min(.4,Math.max(.04,ne*.9)),s.shadow.bias=-5e-5,R&&(P.force=!0),r.getWorldDirection(b.dir),b.c.copy(N).sub(r.position);let z=b.c.dot(b.dir);d.near=z-450,d.far=z+9e3}else l.update(s,null,c,ee)&&(P.force=!0),s.shadow.radius=2.5,s.shadow.normalBias=.4,s.shadow.bias=-3e-4,I.e=C;let L=l.rect;if((P.force||F||Math.abs(E-P.m)>5e-4||(D?Math.abs(O-P.cut)>.005:P.cut!==-1)||x.modelVisible!==P.vis||!!A!==P.real||L!==P.fit||L&&(L.l!==P.fl||L.b!==P.fb||L.r-L.l!==P.fw)||_.current!==P.trees||pu!==P.rev)&&!N){Object.assign(P,{force:!1,e:C,m:E,cut:D?O:-1,vis:x.modelVisible,real:!!A,sx:M.x,sy:M.y,sz:M.z,fit:L,fl:L?.l??NaN,fb:L?.b??NaN,fw:L?L.r-L.l:NaN,trees:_.current,rev:pu}),n.shadowMap.needsUpdate=!0;let e=A&&S>=0?k[S]:null,t=A&&e?A.realTrees(e.meshes):null,r=!!(A&&t&&!j&&C<.02&&E>.999&&e.group.visible&&x.modelVisible[S]!==!1);A&&t&&r&&A.treeShade.render(n,t.group,A.sunDir,e.group),A&&(A.uniforms.uTreeShadeOn.value=+!!r)}}),(0,$.jsxs)($.Fragment,{children:[(0,$.jsx)(`primitive`,{object:a}),(0,$.jsx)(`primitive`,{object:s}),(0,$.jsx)(`primitive`,{object:s.target}),(0,$.jsx)(gu,{model:e,size:t}),(0,$.jsx)(_u,{model:e,size:t}),(0,$.jsx)(vu,{model:e}),(0,$.jsx)(su,{model:e,size:t})]})}function gu({model:e,size:t}){let n=t+cu,r=(0,Y.useMemo)(()=>[new H(-18,0,-18),new H(n,0,-18),new H(n,0,n),new H(-18,0,n),new H(-18,0,-18)],[-18,n]),i=(0,Y.useRef)([]),a=(0,Y.useRef)(null),{camera:o,size:s}=me(),c=(0,Y.useMemo)(()=>new H,[]),l=e.layers.length,u=[[-18,-18],[n,-18],[n,n],[-18,n]];return Ae(()=>{let t=W.getState(),n=t.explode,r=n>.04&&t.modelIn>.5,u=t=>e.layers[t].yMin+e.layers[t].off*n;i.current.forEach((e,n)=>{if(!e)return;e.position.y=u(n),e.visible=r&&t.modelVisible[n]!==!1;let i=document.getElementById(`mtag-${n}`);i&&$t(i,c.set(-18,u(n),-18),o,s)});let d=a.current;d&&(d.position.y=u(0),d.scale.y=Math.max(u(l-1)-u(0),.001),d.visible=r)}),(0,$.jsxs)(`group`,{name:`model-frames`,children:[e.layers.map((e,t)=>(0,$.jsx)(`group`,{ref:e=>void(i.current[t]=e),visible:!1,children:(0,$.jsx)(Ne,{points:r,color:`#a78bfa`,lineWidth:1,transparent:!0,opacity:.7})},e.info.id)),(0,$.jsx)(`group`,{ref:a,visible:!1,children:u.map(([e,t])=>(0,$.jsx)(Ne,{points:[new H(e,0,t),new H(e,1,t)],color:`#a78bfa`,lineWidth:1,dashed:!0,dashSize:.012,gapSize:.008,transparent:!0,opacity:.6},`${e}${t}`))})]})}function _u({model:e,size:t}){let{camera:n,gl:r,scene:i}=me();return(0,Y.useEffect)(()=>{let a=r.domElement,o=e.layers.findIndex(e=>e.kind===`feature`),s=e.layers.findIndex(e=>e.info.id===`trees`),c=.5,l=new je(1,1),u=new k,d=new Float64Array(40),f=new Float64Array(d.length),p=new Float64Array(d.length),m=!1,h=null,_=0,v=0,y=null,b=null,x=0,S=null,C=null,w=-1,T=()=>{let t=W.getState(),n=o>=0&&t.modelVisible[o]!==!1&&e.features.length>0,r=s>=0&&t.modelVisible[s]!==!1&&e.treeMeshes.length>0&&!!e.treePick;return t.mode===`model`&&t.modelIn>=.999&&(n||r)},E=()=>{let t=W.getState(),r=a.getBoundingClientRect();n.updateMatrixWorld(),f.set(n.matrixWorld.elements,0),f.set(n.projectionMatrix.elements,16),f[32]=t.explode,f[33]=t.cut,f[34]=Math.max(1,Math.round(r.width*c)),f[35]=Math.max(1,Math.round(r.height*c)),f[36]=pu,f[37]=+(t.look===`real`),f[38]=e.features.length+e.treeMeshes.length;let i=m&&h===t.modelVisible;for(let e=0;e<d.length&&i;e++)i=d[e]===f[e];let o=!0;for(let e=0;e<d.length&&o;e++)o=p[e]===f[e];return o||(_=performance.now(),p.set(f)),i},D=()=>{let t=W.getState();d.set(f),h=t.modelVisible,m=!0;let a=++x,o=f[34],s=f[35];(l.width!==o||l.height!==s)&&l.setSize(o,s);let c=e.features.map(e=>e.material),p=e.treeMeshes.map(e=>e.material);e.pick.side=t.cut<.999?2:0;for(let t of e.features)t.material=e.pick;if(e.treePick)for(let t of e.treeMeshes)t.material=e.treePick;let g=n.layers.mask;n.layers.set(7);let _=i.background,v=i.fog;i.background=null,i.fog=null;let y=[r.shadowMap.autoUpdate,r.shadowMap.needsUpdate];r.shadowMap.autoUpdate=r.shadowMap.needsUpdate=!1,r.getClearColor(u);let b=r.getClearAlpha(),w=r.getRenderTarget();r.setRenderTarget(l),r.setClearColor(0,0),r.clear(),r.render(i,n),r.setRenderTarget(w),r.setClearColor(u,b),[r.shadowMap.autoUpdate,r.shadowMap.needsUpdate]=y,i.background=_,i.fog=v,n.layers.mask=g,e.features.forEach((e,t)=>e.material=c[t]),e.treeMeshes.forEach((e,t)=>e.material=p[t]);let T=new Uint8Array(o*s*4),E=r.readRenderTargetPixelsAsync(l,0,0,o,s,T).then(()=>{a===x&&(S={gen:a,w:o,h:s,px:T}),C===E&&(C=null)},()=>{C===E&&(C=null)});return C=E,E},O=(t,n)=>{let r=t[n]+t[n+1]*256+t[n+2]*65536-1;return r>=1048576?r-1048576<e.trees.length?r:-1:r<e.buildings.length||!e.buildings.length?r:-1},A=(e,t)=>{let n=S;if(!n||n.gen!==x)return null;let r=Math.min(n.w-1,Math.max(0,Math.floor(e*c))),i=Math.min(n.h-1,Math.max(0,n.h-1-Math.floor(t*c)));return O(n.px,(i*n.w+r)*4)},j=async(e,t,n)=>{if(!E()){if(n&&120-(performance.now()-_)>0)return null;D()}let r=A(e,t);return r===null?(C&&await C,A(e,t)??-1):r},M=()=>{w=-1,e.feature.uHover.value!==-1&&(e.feature.uHover.value=-1,hn()),a.style.cursor=``;let t=W.getState();t.hover?.head&&t.set({hover:null})},N=(t,n,r)=>{if(t<0)return M();let i={x:n,y:r,text:[]},o=t!==w;if(w=t,t>=1048576){e.feature.uHover.value!==-1&&(e.feature.uHover.value=-1,hn()),a.style.cursor=``;let s=e.trees[t-ii],c=W.getState().hover;o||!c?W.getState().set({hover:{...i,head:pn(s),rows:Zt(s)}}):W.getState().set({hover:{...c,x:n,y:r}});return}e.feature.uHover.value!==t&&(e.feature.uHover.value=t,hn()),a.style.cursor=`pointer`;let s=W.getState().hover;if(o||!s){let n=e.buildings[t];W.getState().set({hover:{...i,head:Tn(n,t),rows:yn(n,t)}})}else W.getState().set({hover:{...s,x:n,y:r}})},P=0,F=()=>{v=0;let e=y;if(!e||e.buttons||!T())return M();let t=a.getBoundingClientRect(),n=e.clientX-t.left,r=e.clientY-t.top;j(n,r,!0).then(t=>{t===null?(clearTimeout(P),P=window.setTimeout(()=>{v||=requestAnimationFrame(F)},120)):y===e?!e.buttons&&T()&&N(t,n,r):!v&&y&&(v=requestAnimationFrame(F))})},ee=e=>{e.pointerType!==`touch`&&(y=e,v||=requestAnimationFrame(F))},te=()=>{y=null,M()},I=e=>{b={x:e.clientX,y:e.clientY,t:performance.now()}},L=(t,n)=>{let r=W.getState(),i=t>=0&&t<1048576;e.feature.uPin.value=i?t:-1,hn(),r.set({pinned:i?t:null,probe:i||t>=1048576?null:re(n)})},R=e=>{let t=b;if(b=null,!t||Math.hypot(e.clientX-t.x,e.clientY-t.y)>5||performance.now()-t.t>700)return;let n=W.getState();if(n.mode!==`model`||n.modelIn<.999)return;let r=a.getBoundingClientRect(),i=e.clientX-r.left,o=e.clientY-r.top;if(!T())return L(-1,e);j(i,o,!1).then(t=>L(t??-1,e))},ne=new g,z=e.layers.findIndex(e=>e.info.id===`ground`),re=r=>{if(z<0)return null;let i=a.getBoundingClientRect();ne.setFromCamera(new V((r.clientX-i.left)/i.width*2-1,-((r.clientY-i.top)/i.height*2-1)),n);let o=e.layers[z],s=ne.intersectObjects(o.meshes.filter(e=>e.isMesh&&e.visible),!1);if(!s.length)return null;let c=s[0].point;return{x:c.x-t/2,y:c.y-o.group.position.y,z:c.z-t/2}};a.addEventListener(`pointermove`,ee),a.addEventListener(`pointerleave`,te),a.addEventListener(`pointerdown`,I),a.addEventListener(`pointerup`,R);let ie=W.subscribe((e,t)=>{(e.mode!==t.mode||e.modelIn<.999&&t.modelIn>=.999)&&M()});return()=>{a.removeEventListener(`pointermove`,ee),a.removeEventListener(`pointerleave`,te),a.removeEventListener(`pointerdown`,I),a.removeEventListener(`pointerup`,R),ie(),v&&cancelAnimationFrame(v),clearTimeout(P),M(),l.dispose()}},[n,r,i,e,t]),null}function vu({model:e}){let t=W(e=>e.pinned),n=e.layers.find(e=>e.kind===`feature`);return(0,Y.useEffect)(()=>{let t=n?.group.parent;Ut(e=>{let n=t?.position;return n?e.clone().translate(n):e.clone()}),Ht(t=>{let n=e.parts();if(!Number.isInteger(t)||t<0||t*6+5>=n.boxes.length)return null;let r=n.boxes,i=new d(new H(r[t*6],r[t*6+1],r[t*6+2]),new H(r[t*6+3],r[t*6+4],r[t*6+5]));return i.isEmpty()?null:i});let r=globalThis.requestIdleCallback,i=r?r(()=>void e.parts(),{timeout:4e3}):setTimeout(()=>void e.parts(),1500);return()=>{Ht(null),Ut(null);let e=globalThis.cancelIdleCallback;e?e(i):clearTimeout(i)}},[e,n]),(0,Y.useEffect)(()=>{if(e.feature.uPin.value=t??-1,hn(),t==null||!n)return;let r=e.parts(),i=[];for(let[n,a,o]of r.runs[t]??[]){let t=e.features[n],r=t.userData.axonDrawGeometry??t.geometry,s=r.attributes.position.array,c=r.index?.array;for(let e=a;e<a+o;e++){let t=(c?c[e]:e)*3;i.push(s[t],s[t+1],s[t+2])}}Ct(t,{ifHidden:!0});let a=W.subscribe((e,n)=>{e.stagePad!==n.stagePad&&setTimeout(()=>Ct(t,{ifHidden:!0}),260)});if(!i.length)return a;let o=new Le;o.setAttribute(`position`,new B(i,3));let s=new ae(o,24),c=s.attributes.position.array,l=new Float32Array(c.length),u=new ji,d=new Xi(u,new Oi({color:7153881,linewidth:2.2})),f=new Xi(u,new Oi({color:8141549,linewidth:1.2,transparent:!0,opacity:.35,depthTest:!1}));d.renderOrder=6,f.renderOrder=5;let p=-1,m=t=>{if(!(Math.abs(t-p)<1e-4)){p=t;for(let n=0;n<c.length;n+=3)l[n]=c[n],l[n+1]=Wr(c[n+1],e.squash,t),l[n+2]=c[n+2];u.setPositions(l)}};m(W.getState().explode);let h=W.subscribe(e=>m(e.explode));return n.group.add(f,d),hn(),()=>{h(),a(),n.group.remove(f,d),o.dispose(),s.dispose(),u.dispose(),d.material.dispose(),f.material.dispose(),hn()}},[t,e,n]),(0,Y.useEffect)(()=>()=>void(e.feature.uPin.value=-1),[e]),null}export{hu as ModelScene,gi as loadModel};