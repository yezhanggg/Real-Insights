import{$ as e,$n as t,$t as n,A as r,An as i,At as a,B as o,Bn as s,Bt as c,C as l,Cn as u,Ct as d,D as f,Dn as p,Dt as m,E as h,En as g,Et as _,F as v,Fn as y,Ft as b,G as x,Gn as S,Gt as C,H as w,Hn as T,Ht as E,I as D,In as O,It as k,J as A,Jn as j,Jt as M,K as N,Kn as ee,Kt as P,L as F,Ln as te,Lt as I,M as L,Mn as R,Mt as z,N as ne,Nn as re,Nt as ie,O as ae,On as oe,Ot as se,P as ce,Pn as le,Pt as ue,Q as de,Qn as B,Qt as fe,R as pe,Rn as me,Rt as he,S as ge,Sn as _e,St as ve,T as ye,Tn as be,Tt as xe,U as Se,Un as V,Ut as Ce,V as we,Vn as Te,Vt as Ee,W as De,Wn as H,Wt as Oe,X as ke,Xn as Ae,Xt as je,Y as Me,Yn as Ne,Yt as Pe,Z as Fe,Zn as Ie,Zt as Le,_ as Re,_n as ze,_t as Be,a as Ve,an as He,at as Ue,b as We,bn as Ge,bt as U,c as Ke,cn as qe,ct as Je,d as Ye,dn as Xe,dt as Ze,en as Qe,er as $e,et,f as tt,fn as nt,ft as rt,g as it,gn as at,gt as ot,h as st,hn as ct,ht as lt,i as ut,in as W,it as dt,j as ft,jn as pt,jt as mt,k as ht,kn as gt,kt as _t,l as vt,ln as yt,lt as bt,m as xt,mn as St,mt as Ct,n as wt,nn as Tt,nr as Et,nt as Dt,o as Ot,on as kt,ot as At,p as jt,pn as Mt,pt as Nt,q as Pt,qn as Ft,qt as It,r as Lt,rn as G,rr as Rt,rt as zt,s as Bt,sn as Vt,st as Ht,t as Ut,tn as Wt,tr as Gt,tt as Kt,u as qt,un as Jt,ut as Yt,v as Xt,vn as Zt,vt as Qt,w as $t,wn as en,wt as tn,x as nn,xn as rn,xt as an,y as on,yn as sn,yt as cn,z as ln,zn as un,zt as dn}from"./index-D-EKzykJ.js";var K=Rt(Et()),fn=Rt(Gt()),pn=new H,mn=new H,hn=new H,gn=new V;function _n(e,t,n){let r=pn.setFromMatrixPosition(e.matrixWorld);r.project(t);let i=n.width/2,a=n.height/2;return[r.x*i+i,-(r.y*a)+a]}function vn(e,t){let n=pn.setFromMatrixPosition(e.matrixWorld),r=mn.setFromMatrixPosition(t.matrixWorld),i=n.sub(r),a=t.getWorldDirection(hn);return i.angleTo(a)>Math.PI/2}function yn(e,t,n,r){let i=pn.setFromMatrixPosition(e.matrixWorld),a=i.clone();a.project(t),gn.set(a.x,a.y),n.setFromCamera(gn,t);let o=n.intersectObjects(r,!0);if(o.length){let e=o[0].distance;return i.distanceTo(n.ray.origin)<e}return!0}function bn(e,t){if(t instanceof ct)return t.zoom;if(t instanceof ze){let n=pn.setFromMatrixPosition(e.matrixWorld),r=mn.setFromMatrixPosition(t.matrixWorld),i=t.fov*Math.PI/180,a=n.distanceTo(r);return 1/(2*Math.tan(i/2)*a)}return 1}function xn(e,t,n){if(t instanceof ze||t instanceof ct){let r=pn.setFromMatrixPosition(e.matrixWorld),i=mn.setFromMatrixPosition(t.matrixWorld),a=r.distanceTo(i),o=(n[1]-n[0])/(t.far-t.near),s=n[1]-o*t.far;return Math.round(o*a+s)}}var Sn=e=>Math.abs(e)<1e-10?0:e;function Cn(e,t,n=``){let r=`matrix3d(`;for(let n=0;n!==16;n++)r+=Sn(t[n]*e.elements[n])+(n===15?`)`:`,`);return n+r}var wn=(e=>t=>Cn(t,e))([1,-1,1,1,1,-1,1,1,1,-1,1,1,1,-1,1,1]),Tn=(e=>(t,n)=>Cn(t,e(n),`translate(-50%,-50%)`))(e=>[1/e,1/e,1/e,1,-1/e,-1/e,-1/e,-1,1/e,1/e,1/e,1,1,1,1,1]);function En(e){return e&&typeof e==`object`&&`current`in e}var Dn=K.forwardRef(({children:e,eps:t=.001,style:n,className:r,prepend:i,center:a,fullscreen:o,portal:s,distanceFactor:c,sprite:l=!1,transform:u=!1,occlude:d,onOcclude:f,castShadow:p,receiveShadow:m,material:h,geometry:g,zIndexRange:_=[16777271,0],calculatePosition:v=_n,as:y=`div`,wrapperClass:b,pointerEvents:x=`auto`,...S},C)=>{let{gl:w,camera:T,scene:E,size:D,raycaster:O,events:k,viewport:A}=At(),[j]=K.useState(()=>document.createElement(y)),M=K.useRef(null),N=K.useRef(null),ee=K.useRef(0),P=K.useRef([0,0]),F=K.useRef(null),te=K.useRef(null),I=s?.current||k.connected||w.domElement.parentNode,L=K.useRef(null),R=K.useRef(!1),z=K.useMemo(()=>d&&d!==`blending`||Array.isArray(d)&&d.length&&En(d[0]),[d]);K.useLayoutEffect(()=>{let e=w.domElement;d&&d===`blending`?(e.style.zIndex=`${Math.floor(_[0]/2)}`,e.style.position=`absolute`,e.style.pointerEvents=`none`):(e.style.zIndex=null,e.style.position=null,e.style.pointerEvents=null)},[d]),K.useLayoutEffect(()=>{if(N.current){let e=M.current=fn.createRoot(j);if(E.updateMatrixWorld(),u)j.style.cssText=`position:absolute;top:0;left:0;pointer-events:none;overflow:hidden;`;else{let e=v(N.current,T,D);j.style.cssText=`position:absolute;top:0;left:0;transform:translate3d(${e[0]}px,${e[1]}px,0);transform-origin:0 0;`}return I&&(i?I.prepend(j):I.appendChild(j)),()=>{I&&I.removeChild(j),e.unmount()}}},[I,u]),K.useLayoutEffect(()=>{b&&(j.className=b)},[b]);let ne=K.useMemo(()=>u?{position:`absolute`,top:0,left:0,width:D.width,height:D.height,transformStyle:`preserve-3d`,pointerEvents:`none`}:{position:`absolute`,transform:a?`translate3d(-50%,-50%,0)`:`none`,...o&&{top:-D.height/2,left:-D.width/2,width:D.width,height:D.height},...n},[n,a,o,D,u]),re=K.useMemo(()=>({position:`absolute`,pointerEvents:x}),[x]);K.useLayoutEffect(()=>{if(R.current=!1,u){var t;(t=M.current)==null||t.render(K.createElement(`div`,{ref:F,style:ne},K.createElement(`div`,{ref:te,style:re},K.createElement(`div`,{ref:C,className:r,style:n,children:e}))))}else{var i;(i=M.current)==null||i.render(K.createElement(`div`,{ref:C,style:ne,className:r,children:e}))}});let ie=K.useRef(!0);Ue(e=>{if(N.current){T.updateMatrixWorld(),N.current.updateWorldMatrix(!0,!1);let e=u?P.current:v(N.current,T,D);if(u||Math.abs(ee.current-T.zoom)>t||Math.abs(P.current[0]-e[0])>t||Math.abs(P.current[1]-e[1])>t){let t=vn(N.current,T),n=!1;z&&(Array.isArray(d)?n=d.map(e=>e.current):d!==`blending`&&(n=[E]));let r=ie.current;if(n){let e=yn(N.current,T,O,n);ie.current=e&&!t}else ie.current=!t;r!==ie.current&&(f?f(!ie.current):j.style.display=ie.current?`block`:`none`);let i=Math.floor(_[0]/2),a=d?z?[_[0],i]:[i-1,0]:_;if(j.style.zIndex=`${xn(N.current,T,a)}`,u){let[e,t]=[D.width/2,D.height/2],n=T.projectionMatrix.elements[5]*t,{isOrthographicCamera:r,top:i,left:a,bottom:o,right:s}=T,u=wn(T.matrixWorldInverse),d=r?`scale(${n})translate(${Sn(-(s+a)/2)}px,${Sn((i+o)/2)}px)`:`translateZ(${n}px)`,f=N.current.matrixWorld;l&&(f=T.matrixWorldInverse.clone().transpose().copyPosition(f).scale(N.current.scale),f.elements[3]=f.elements[7]=f.elements[11]=0,f.elements[15]=1),j.style.width=D.width+`px`,j.style.height=D.height+`px`,j.style.perspective=r?``:`${n}px`,F.current&&te.current&&(F.current.style.transform=`${d}${u}translate(${e}px,${t}px)`,te.current.style.transform=Tn(f,1/((c||10)/400)))}else{let t=c===void 0?1:bn(N.current,T)*c;j.style.transform=`translate3d(${e[0]}px,${e[1]}px,0) scale(${t})`}P.current=e,ee.current=T.zoom}}if(!z&&L.current&&!R.current){if(u){if(F.current){let e=F.current.children[0];if(e!=null&&e.clientWidth&&e!=null&&e.clientHeight){let{isOrthographicCamera:t}=T;if(t||g)S.scale&&(Array.isArray(S.scale)?S.scale instanceof H?L.current.scale.copy(S.scale.clone().divideScalar(1)):L.current.scale.set(1/S.scale[0],1/S.scale[1],1/S.scale[2]):L.current.scale.setScalar(1/S.scale));else{let t=(c||10)/400,n=e.clientWidth*t,r=e.clientHeight*t;L.current.scale.set(n,r,1)}R.current=!0}}}else{let t=j.children[0];if(t!=null&&t.clientWidth&&t!=null&&t.clientHeight){let e=1/A.factor,n=t.clientWidth*e,r=t.clientHeight*e;L.current.scale.set(n,r,1),R.current=!0}L.current.lookAt(e.camera.position)}}});let ae=K.useMemo(()=>({vertexShader:u?void 0:`
          /*
            This shader is from the THREE's SpriteMaterial.
            We need to turn the backing plane into a Sprite
            (make it always face the camera) if "transfrom"
            is false.
          */
          #include <common>

          void main() {
            vec2 center = vec2(0., 1.);
            float rotation = 0.0;

            // This is somewhat arbitrary, but it seems to work well
            // Need to figure out how to derive this dynamically if it even matters
            float size = 0.03;

            vec4 mvPosition = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
            vec2 scale;
            scale.x = length( vec3( modelMatrix[ 0 ].x, modelMatrix[ 0 ].y, modelMatrix[ 0 ].z ) );
            scale.y = length( vec3( modelMatrix[ 1 ].x, modelMatrix[ 1 ].y, modelMatrix[ 1 ].z ) );

            bool isPerspective = isPerspectiveMatrix( projectionMatrix );
            if ( isPerspective ) scale *= - mvPosition.z;

            vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale * size;
            vec2 rotatedPosition;
            rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
            rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
            mvPosition.xy += rotatedPosition;

            gl_Position = projectionMatrix * mvPosition;
          }
      `,fragmentShader:`
        void main() {
          gl_FragColor = vec4(0.0, 0.0, 0.0, 0.0);
        }
      `}),[u]);return K.createElement(`group`,Ne({},S,{ref:N}),d&&!z&&K.createElement(`mesh`,{castShadow:p,receiveShadow:m,ref:L},g||K.createElement(`planeGeometry`,null),h||K.createElement(`shaderMaterial`,{side:2,vertexShader:ae.vertexShader,fragmentShader:ae.fragmentShader})))});function On(e,t){if(t===0)return console.warn(`THREE.BufferGeometryUtils.toTrianglesDrawMode(): Geometry already defined as triangles.`),e;if(t===2||t===1){let n=e.getIndex();if(n===null){let t=[],r=e.getAttribute(`position`);if(r!==void 0){for(let e=0;e<r.count;e++)t.push(e);e.setIndex(t),n=e.getIndex()}else return console.error(`THREE.BufferGeometryUtils.toTrianglesDrawMode(): Undefined position attribute. Processing not possible.`),e}let r=n.count-2,i=[];if(t===2)for(let e=1;e<=r;e++)i.push(n.getX(0)),i.push(n.getX(e)),i.push(n.getX(e+1));else for(let e=0;e<r;e++)e%2==0?(i.push(n.getX(e)),i.push(n.getX(e+1)),i.push(n.getX(e+2))):(i.push(n.getX(e+2)),i.push(n.getX(e+1)),i.push(n.getX(e)));return i.length/3!==r&&console.error(`THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unable to generate correct amount of triangles.`),e.setIndex(i),e.clearGroups(),e}return console.error(`THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unknown draw mode:`,t),e}function kn(e){let t=new Map,n=new Map,r=e.clone();return An(e,r,function(e,r){t.set(r,e),n.set(e,r)}),r.traverse(function(e){if(!e.isSkinnedMesh)return;let r=e,i=t.get(e),a=i.skeleton.bones;r.skeleton=i.skeleton.clone(),r.bindMatrix.copy(i.bindMatrix),r.skeleton.bones=a.map(function(e){return n.get(e)}),r.bind(r.skeleton,r.bindMatrix)}),r}function An(e,t,n){n(e,t);for(let r=0;r<e.children.length;r++)An(e.children[r],t.children[r],n)}var jn=class extends n{constructor(e){super(e),this.dracoLoader=null,this.ktx2Loader=null,this.meshoptDecoder=null,this.pluginCallbacks=[],this.register(function(e){return new In(e)}),this.register(function(e){return new Ln(e)}),this.register(function(e){return new Rn(e)}),this.register(function(e){return new qn(e)}),this.register(function(e){return new Jn(e)}),this.register(function(e){return new Yn(e)}),this.register(function(e){return new Bn(e)}),this.register(function(e){return new Vn(e)}),this.register(function(e){return new Hn(e)}),this.register(function(e){return new Un(e)}),this.register(function(e){return new Fn(e)}),this.register(function(e){return new Wn(e)}),this.register(function(e){return new zn(e)}),this.register(function(e){return new Kn(e)}),this.register(function(e){return new Gn(e)}),this.register(function(e){return new Nn(e)}),this.register(function(e){return new Xn(e,J.EXT_MESHOPT_COMPRESSION)}),this.register(function(e){return new Xn(e,J.KHR_MESHOPT_COMPRESSION)}),this.register(function(e){return new Zn(e)})}load(e,t,n,r){let i=this,a;if(this.resourcePath!==``)a=this.resourcePath;else if(this.path!==``){let t=Qe.extractUrlBase(e);a=Qe.resolveURL(t,this.path)}else a=Qe.extractUrlBase(e);this.manager.itemStart(e);let o=function(t){r?r(t):console.error(t),i.manager.itemError(e),i.manager.itemEnd(e)},s=new m(this.manager);s.setPriority(this.priority),s.setCache(this.cache),s.setPath(this.path),s.setResponseType(`arraybuffer`),s.setRequestHeader(this.requestHeader),s.setWithCredentials(this.withCredentials),s.load(e,function(n){try{i.parse(n,a,function(n){t(n),i.manager.itemEnd(e)},o)}catch(e){o(e)}},n,o)}setDRACOLoader(e){return this.dracoLoader=e,this}setKTX2Loader(e){return this.ktx2Loader=e,this}setMeshoptDecoder(e){return this.meshoptDecoder=e,this}register(e){return this.pluginCallbacks.indexOf(e)===-1&&this.pluginCallbacks.push(e),this}unregister(e){return this.pluginCallbacks.indexOf(e)!==-1&&this.pluginCallbacks.splice(this.pluginCallbacks.indexOf(e),1),this}parse(e,t,n,r){let i,a={},o={},s=new TextDecoder;if(typeof e==`string`)i=JSON.parse(e);else if(e instanceof ArrayBuffer){if(s.decode(new Uint8Array(e,0,4))===Qn){try{a[J.KHR_BINARY_GLTF]=new tr(e)}catch(e){r&&r(e);return}i=JSON.parse(a[J.KHR_BINARY_GLTF].content)}else i=JSON.parse(s.decode(e))}else i=e;if(i.asset===void 0||i.asset.version[0]<2){r&&r(Error(`THREE.GLTFLoader: Unsupported asset. glTF versions >=2.0 are supported.`));return}let c=new Dr(i,{path:t||this.resourcePath||``,crossOrigin:this.crossOrigin,priority:this.priority,cache:this.cache,withCredentials:this.withCredentials,requestHeader:this.requestHeader,manager:this.manager,ktx2Loader:this.ktx2Loader,meshoptDecoder:this.meshoptDecoder});c.fileLoader.setRequestHeader(this.requestHeader);for(let e=0;e<this.pluginCallbacks.length;e++){let t=this.pluginCallbacks[e](c);t.name||console.error(`THREE.GLTFLoader: Invalid plugin found: missing name`),o[t.name]=t,a[t.name]=!0}if(i.extensionsUsed)for(let e=0;e<i.extensionsUsed.length;++e){let t=i.extensionsUsed[e],n=i.extensionsRequired||[];switch(t){case J.KHR_MATERIALS_UNLIT:a[t]=new Pn;break;case J.KHR_DRACO_MESH_COMPRESSION:a[t]=new nr(i,this.dracoLoader);break;case J.KHR_TEXTURE_TRANSFORM:a[t]=new rr;break;case J.KHR_MESH_QUANTIZATION:a[t]=new ir;break;default:n.indexOf(t)>=0&&o[t]===void 0&&console.warn(`THREE.GLTFLoader: Unknown extension "`+t+`".`)}}c.setExtensions(a),c.setPlugins(o),c.parse(n,r)}parseAsync(e,t){let n=this;return new Promise(function(r,i){n.parse(e,t,r,i)})}};function Mn(){let e={};return{get:function(t){return e[t]},add:function(t,n){e[t]=n},remove:function(t){delete e[t]},removeAll:function(){e={}}}}function q(e,t,n){let r=e.json.materials[t];return r.extensions&&r.extensions[n]?r.extensions[n]:null}var J={KHR_BINARY_GLTF:`KHR_binary_glTF`,KHR_DRACO_MESH_COMPRESSION:`KHR_draco_mesh_compression`,KHR_LIGHTS_PUNCTUAL:`KHR_lights_punctual`,KHR_MATERIALS_CLEARCOAT:`KHR_materials_clearcoat`,KHR_MATERIALS_DIFFUSE_ROUGHNESS:`KHR_materials_diffuse_roughness`,KHR_MATERIALS_DISPERSION:`KHR_materials_dispersion`,KHR_MATERIALS_IOR:`KHR_materials_ior`,KHR_MATERIALS_SHEEN:`KHR_materials_sheen`,KHR_MATERIALS_SPECULAR:`KHR_materials_specular`,KHR_MATERIALS_TRANSMISSION:`KHR_materials_transmission`,KHR_MATERIALS_IRIDESCENCE:`KHR_materials_iridescence`,KHR_MATERIALS_ANISOTROPY:`KHR_materials_anisotropy`,KHR_MATERIALS_UNLIT:`KHR_materials_unlit`,KHR_MATERIALS_VOLUME:`KHR_materials_volume`,KHR_TEXTURE_BASISU:`KHR_texture_basisu`,KHR_TEXTURE_TRANSFORM:`KHR_texture_transform`,KHR_MESH_QUANTIZATION:`KHR_mesh_quantization`,KHR_MATERIALS_EMISSIVE_STRENGTH:`KHR_materials_emissive_strength`,EXT_MATERIALS_BUMP:`EXT_materials_bump`,EXT_TEXTURE_WEBP:`EXT_texture_webp`,EXT_TEXTURE_AVIF:`EXT_texture_avif`,EXT_MESHOPT_COMPRESSION:`EXT_meshopt_compression`,KHR_MESHOPT_COMPRESSION:`KHR_meshopt_compression`,EXT_MESH_GPU_INSTANCING:`EXT_mesh_gpu_instancing`},Nn=class{constructor(e){this.parser=e,this.name=J.KHR_LIGHTS_PUNCTUAL,this.cache={refs:{},uses:{}}}_markDefs(){let e=this.parser,t=this.parser.json.nodes||[];for(let n=0,r=t.length;n<r;n++){let r=t[n];r.extensions&&r.extensions[this.name]&&r.extensions[this.name].light!==void 0&&e._addNodeRef(this.cache,r.extensions[this.name].light)}}_loadLight(e){let t=this.parser,n=`light:`+e,r=t.cache.get(n);if(r)return r;let i=t.json,a=((i.extensions&&i.extensions[this.name]||{}).lights||[])[e],o,s=new U(0xffffff);a.color!==void 0&&s.setRGB(a.color[0],a.color[1],a.color[2],fe);let c=a.range===void 0?0:a.range;switch(a.type){case`directional`:o=new tn(s),o.target.position.set(0,0,-1),o.add(o.target);break;case`point`:o=new Ge(s),o.distance=c;break;case`spot`:o=new me(s),o.distance=c,a.spot=a.spot||{},a.spot.innerConeAngle=a.spot.innerConeAngle===void 0?0:a.spot.innerConeAngle,a.spot.outerConeAngle=a.spot.outerConeAngle===void 0?Math.PI/4:a.spot.outerConeAngle,o.angle=a.spot.outerConeAngle,o.penumbra=1-a.spot.innerConeAngle/a.spot.outerConeAngle,o.target.position.set(0,0,-1),o.add(o.target);break;default:throw Error(`THREE.GLTFLoader: Unexpected light type: `+a.type)}return o.position.set(0,0,0),yr(o,a),a.intensity!==void 0&&(o.intensity=a.intensity),o.name=t.createUniqueName(a.name||`light_`+e),r=Promise.resolve(o),t.cache.add(n,r),r}getDependency(e,t){if(e===`light`)return this._loadLight(t)}createNodeAttachment(e){let t=this,n=this.parser,r=n.json.nodes[e],i=(r.extensions&&r.extensions[this.name]||{}).light;return i===void 0?null:this._loadLight(i).then(function(e){return n._getNodeRef(t.cache,i,e)})}},Pn=class{constructor(){this.name=J.KHR_MATERIALS_UNLIT}getMaterialType(){return He}extendParams(e,t,n){let r=[];e.color=new U(1,1,1),e.opacity=1;let a=t.pbrMetallicRoughness;if(a){if(Array.isArray(a.baseColorFactor)){let t=a.baseColorFactor;e.color.setRGB(t[0],t[1],t[2],fe),e.opacity=t[3]}a.baseColorTexture!==void 0&&r.push(n.assignTexture(e,`map`,a.baseColorTexture,i))}return Promise.all(r)}},Fn=class{constructor(e){this.parser=e,this.name=J.KHR_MATERIALS_EMISSIVE_STRENGTH}extendMaterialParams(e,t){let n=q(this.parser,e,this.name);return n===null||n.emissiveStrength!==void 0&&(t.emissiveIntensity=n.emissiveStrength),Promise.resolve()}},In=class{constructor(e){this.parser=e,this.name=J.KHR_MATERIALS_CLEARCOAT}getMaterialType(e){return q(this.parser,e,this.name)===null?null:Vt}extendMaterialParams(e,t){let n=q(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];if(n.clearcoatFactor!==void 0&&(t.clearcoat=n.clearcoatFactor),n.clearcoatTexture!==void 0&&r.push(this.parser.assignTexture(t,`clearcoatMap`,n.clearcoatTexture)),n.clearcoatRoughnessFactor!==void 0&&(t.clearcoatRoughness=n.clearcoatRoughnessFactor),n.clearcoatRoughnessTexture!==void 0&&r.push(this.parser.assignTexture(t,`clearcoatRoughnessMap`,n.clearcoatRoughnessTexture)),n.clearcoatNormalTexture!==void 0&&(r.push(this.parser.assignTexture(t,`clearcoatNormalMap`,n.clearcoatNormalTexture)),n.clearcoatNormalTexture.scale!==void 0)){let e=n.clearcoatNormalTexture.scale;t.clearcoatNormalScale=new V(e,e)}return Promise.all(r)}},Ln=class{constructor(e){this.parser=e,this.name=J.KHR_MATERIALS_DIFFUSE_ROUGHNESS}getMaterialType(e){return q(this.parser,e,this.name)===null?null:Vt}extendMaterialParams(e,t){let n=q(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];return t.diffuseRoughness=n.diffuseRoughnessFactor===void 0?0:n.diffuseRoughnessFactor,n.diffuseRoughnessTexture!==void 0&&r.push(this.parser.assignTexture(t,`diffuseRoughnessMap`,n.diffuseRoughnessTexture)),Promise.all(r)}},Rn=class{constructor(e){this.parser=e,this.name=J.KHR_MATERIALS_DISPERSION}getMaterialType(e){return q(this.parser,e,this.name)===null?null:Vt}extendMaterialParams(e,t){let n=q(this.parser,e,this.name);return n===null||(t.dispersion=n.dispersion===void 0?0:n.dispersion),Promise.resolve()}},zn=class{constructor(e){this.parser=e,this.name=J.KHR_MATERIALS_IRIDESCENCE}getMaterialType(e){return q(this.parser,e,this.name)===null?null:Vt}extendMaterialParams(e,t){let n=q(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];return n.iridescenceFactor!==void 0&&(t.iridescence=n.iridescenceFactor),n.iridescenceTexture!==void 0&&r.push(this.parser.assignTexture(t,`iridescenceMap`,n.iridescenceTexture)),n.iridescenceIor!==void 0&&(t.iridescenceIOR=n.iridescenceIor),n.iridescenceThicknessMinimum!==void 0&&(t.iridescenceThicknessMinimum=n.iridescenceThicknessMinimum),n.iridescenceThicknessMaximum!==void 0&&(t.iridescenceThicknessMaximum=n.iridescenceThicknessMaximum),n.iridescenceThicknessTexture!==void 0&&r.push(this.parser.assignTexture(t,`iridescenceThicknessMap`,n.iridescenceThicknessTexture)),Promise.all(r)}},Bn=class{constructor(e){this.parser=e,this.name=J.KHR_MATERIALS_SHEEN}getMaterialType(e){return q(this.parser,e,this.name)===null?null:Vt}extendMaterialParams(e,t){let n=q(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];if(t.sheenColor=new U(0,0,0),t.sheenRoughness=0,t.sheen=1,n.sheenColorFactor!==void 0){let e=n.sheenColorFactor;t.sheenColor.setRGB(e[0],e[1],e[2],fe)}return n.sheenRoughnessFactor!==void 0&&(t.sheenRoughness=n.sheenRoughnessFactor),n.sheenColorTexture!==void 0&&r.push(this.parser.assignTexture(t,`sheenColorMap`,n.sheenColorTexture,i)),n.sheenRoughnessTexture!==void 0&&r.push(this.parser.assignTexture(t,`sheenRoughnessMap`,n.sheenRoughnessTexture)),Promise.all(r)}},Vn=class{constructor(e){this.parser=e,this.name=J.KHR_MATERIALS_TRANSMISSION}getMaterialType(e){return q(this.parser,e,this.name)===null?null:Vt}extendMaterialParams(e,t){let n=q(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];return n.transmissionFactor!==void 0&&(t.transmission=n.transmissionFactor),n.transmissionTexture!==void 0&&r.push(this.parser.assignTexture(t,`transmissionMap`,n.transmissionTexture)),Promise.all(r)}},Hn=class{constructor(e){this.parser=e,this.name=J.KHR_MATERIALS_VOLUME}getMaterialType(e){return q(this.parser,e,this.name)===null?null:Vt}extendMaterialParams(e,t){let n=q(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];t.thickness=n.thicknessFactor===void 0?0:n.thicknessFactor,n.thicknessTexture!==void 0&&r.push(this.parser.assignTexture(t,`thicknessMap`,n.thicknessTexture)),t.attenuationDistance=n.attenuationDistance||1/0;let i=n.attenuationColor||[1,1,1];return t.attenuationColor=new U().setRGB(i[0],i[1],i[2],fe),Promise.all(r)}},Un=class{constructor(e){this.parser=e,this.name=J.KHR_MATERIALS_IOR}getMaterialType(e){return q(this.parser,e,this.name)===null?null:Vt}extendMaterialParams(e,t){let n=q(this.parser,e,this.name);return n===null||(t.ior=n.ior===void 0?1.5:n.ior,t.ior===0&&(t.ior=1e3)),Promise.resolve()}},Wn=class{constructor(e){this.parser=e,this.name=J.KHR_MATERIALS_SPECULAR}getMaterialType(e){return q(this.parser,e,this.name)===null?null:Vt}extendMaterialParams(e,t){let n=q(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];t.specularIntensity=n.specularFactor===void 0?1:n.specularFactor,n.specularTexture!==void 0&&r.push(this.parser.assignTexture(t,`specularIntensityMap`,n.specularTexture));let a=n.specularColorFactor||[1,1,1];return t.specularColor=new U().setRGB(a[0],a[1],a[2],fe),n.specularColorTexture!==void 0&&r.push(this.parser.assignTexture(t,`specularColorMap`,n.specularColorTexture,i)),Promise.all(r)}},Gn=class{constructor(e){this.parser=e,this.name=J.EXT_MATERIALS_BUMP}getMaterialType(e){return q(this.parser,e,this.name)===null?null:Vt}extendMaterialParams(e,t){let n=q(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];return t.bumpScale=n.bumpFactor===void 0?1:n.bumpFactor,n.bumpTexture!==void 0&&r.push(this.parser.assignTexture(t,`bumpMap`,n.bumpTexture)),Promise.all(r)}},Kn=class{constructor(e){this.parser=e,this.name=J.KHR_MATERIALS_ANISOTROPY}getMaterialType(e){return q(this.parser,e,this.name)===null?null:Vt}extendMaterialParams(e,t){let n=q(this.parser,e,this.name);if(n===null)return Promise.resolve();let r=[];return n.anisotropyStrength!==void 0&&(t.anisotropy=n.anisotropyStrength),n.anisotropyRotation!==void 0&&(t.anisotropyRotation=n.anisotropyRotation),n.anisotropyTexture!==void 0&&r.push(this.parser.assignTexture(t,`anisotropyMap`,n.anisotropyTexture)),Promise.all(r)}},qn=class{constructor(e){this.parser=e,this.name=J.KHR_TEXTURE_BASISU}loadTexture(e){let t=this.parser,n=t.json,r=n.textures[e];if(!r.extensions||!r.extensions[this.name])return null;let i=r.extensions[this.name],a=t.options.ktx2Loader;if(!a){if(n.extensionsRequired&&n.extensionsRequired.indexOf(this.name)>=0)throw Error(`THREE.GLTFLoader: setKTX2Loader must be called before loading KTX2 textures`);return null}return t.loadTextureImage(e,i.source,a)}},Jn=class{constructor(e){this.parser=e,this.name=J.EXT_TEXTURE_WEBP}loadTexture(e){let t=this.name,n=this.parser,r=n.json,i=r.textures[e];if(!i.extensions||!i.extensions[t])return null;let a=i.extensions[t],o=r.images[a.source],s=n.textureLoader;if(o.uri){let e=n.options.manager.getHandler(o.uri);e!==null&&(s=e)}return n.loadTextureImage(e,a.source,s)}},Yn=class{constructor(e){this.parser=e,this.name=J.EXT_TEXTURE_AVIF}loadTexture(e){let t=this.name,n=this.parser,r=n.json,i=r.textures[e];if(!i.extensions||!i.extensions[t])return null;let a=i.extensions[t],o=r.images[a.source],s=n.textureLoader;if(o.uri){let e=n.options.manager.getHandler(o.uri);e!==null&&(s=e)}return n.loadTextureImage(e,a.source,s)}},Xn=class{constructor(e,t){this.name=t,this.parser=e}loadBufferView(e){let t=this.parser.json,n=t.bufferViews[e];if(n.extensions&&n.extensions[this.name]){let e=n.extensions[this.name],r=this.parser.getDependency(`buffer`,e.buffer),i=this.parser.options.meshoptDecoder;if(!i||!i.supported){if(t.extensionsRequired&&t.extensionsRequired.indexOf(this.name)>=0)throw Error(`THREE.GLTFLoader: setMeshoptDecoder must be called before loading compressed files`);return null}return r.then(function(t){let n=e.byteOffset||0,r=e.byteLength||0,a=e.count,o=e.byteStride,s=new Uint8Array(t,n,r);return i.decodeGltfBufferAsync?i.decodeGltfBufferAsync(a,o,s,e.mode,e.filter).then(function(e){return e.buffer}):i.ready.then(function(){let t=new ArrayBuffer(a*o);return i.decodeGltfBuffer(new Uint8Array(t),a,o,s,e.mode,e.filter),t})})}return null}},Zn=class{constructor(e){this.name=J.EXT_MESH_GPU_INSTANCING,this.parser=e}createNodeMesh(e){let t=this.parser.json,n=t.nodes[e];if(!n.extensions||!n.extensions[this.name]||n.mesh===void 0)return null;let r=t.meshes[n.mesh];for(let e of r.primitives)if(e.mode!==cr.TRIANGLES&&e.mode!==cr.TRIANGLE_STRIP&&e.mode!==cr.TRIANGLE_FAN&&e.mode!==void 0)return null;let i=n.extensions[this.name].attributes,a=[],o={};for(let e in i)a.push(this.parser.getDependency(`accessor`,i[e]).then(t=>(o[e]=t,o[e])));return a.length<1?null:(a.push(this.parser.createNodeMesh(e)),Promise.all(a).then(e=>{let t=e.pop(),n=t.isGroup?t.children:[t],r=e[0].count,i=[];for(let e of n){let t=new G,n=new H,a=new en,s=new H(1,1,1),c=new he(e.geometry,e.material,r);for(let e=0;e<r;e++)o.TRANSLATION&&n.fromBufferAttribute(o.TRANSLATION,e),o.ROTATION&&a.fromBufferAttribute(o.ROTATION,e),o.SCALE&&s.fromBufferAttribute(o.SCALE,e),c.setMatrixAt(e,t.compose(n,a,s));let l=null;for(let e in o)if(e===`_COLOR_0`){let t=o[e];c.instanceColor=new b(t.array,t.itemSize,t.normalized)}else if(e!==`TRANSLATION`&&e!==`ROTATION`&&e!==`SCALE`){if(l===null){let e=c.geometry;l=new ot,l.name=e.name;for(let t in e.attributes)l.setAttribute(t,e.attributes[t]);for(let t in e.morphAttributes)l.morphAttributes[t]=e.morphAttributes[t];e.index!==null&&l.setIndex(e.index),l.morphTargetsRelative=e.morphTargetsRelative;for(let t of e.groups)l.addGroup(t.start,t.count,t.materialIndex);e.boundingBox!==null&&(l.boundingBox=e.boundingBox.clone()),e.boundingSphere!==null&&(l.boundingSphere=e.boundingSphere.clone()),l.drawRange.start=e.drawRange.start,l.drawRange.count=e.drawRange.count,l.userData=Object.assign({},e.userData),c.geometry=l}let t=o[e];l.setAttribute(e,new b(t.array,t.itemSize,t.normalized))}St.prototype.copy.call(c,e),this.parser.assignFinalMaterial(c),i.push(c)}return t.isGroup?(t.clear(),t.add(...i),t):i[0]}))}},Qn=`glTF`,$n=12,er={JSON:0x4e4f534a,BIN:5130562},tr=class{constructor(e){this.name=J.KHR_BINARY_GLTF,this.content=null,this.body=null;let t=new DataView(e,0,$n),n=new TextDecoder;if(this.header={magic:n.decode(new Uint8Array(e.slice(0,4))),version:t.getUint32(4,!0),length:t.getUint32(8,!0)},this.header.magic!==Qn)throw Error(`THREE.GLTFLoader: Unsupported glTF-Binary header.`);if(this.header.version<2)throw Error(`THREE.GLTFLoader: Legacy binary file detected.`);let r=this.header.length-$n,i=new DataView(e,$n),a=0;for(;a<r;){let t=i.getUint32(a,!0);a+=4;let r=i.getUint32(a,!0);if(a+=4,r===er.JSON){let r=new Uint8Array(e,$n+a,t);this.content=n.decode(r)}else if(r===er.BIN){let n=$n+a;this.body=e.slice(n,n+t)}a+=t}if(this.content===null)throw Error(`THREE.GLTFLoader: JSON content not found.`)}},nr=class{constructor(e,t){if(!t)throw Error(`THREE.GLTFLoader: No DRACOLoader instance provided.`);this.name=J.KHR_DRACO_MESH_COMPRESSION,this.json=e,this.dracoLoader=t,this.dracoLoader.preload()}decodePrimitive(e,t){let n=this.json,r=this.dracoLoader,i=e.extensions[this.name].bufferView,a=e.extensions[this.name].attributes,o={},s={},c={};for(let e in a){let t=pr[e]||e.toLowerCase();o[t]=a[e]}for(let t in e.attributes){let r=pr[t]||t.toLowerCase();if(a[t]!==void 0){let i=n.accessors[e.attributes[t]];c[r]=lr[i.componentType].name,s[r]=i.normalized===!0}}return t.getDependency(`bufferView`,i).then(function(e){return new Promise(function(t,n){r.decodeDracoFile(e,function(e){for(let t in e.attributes){let n=e.attributes[t],r=s[t];r!==void 0&&(n.normalized=r)}t(e)},o,c,fe,n)})})}},rr=class{constructor(){this.name=J.KHR_TEXTURE_TRANSFORM}extendTexture(e,t){if((t.texCoord===void 0||t.texCoord===e.channel)&&t.offset===void 0&&t.rotation===void 0&&t.scale===void 0)return e;if(e=e.clone(),t.texCoord!==void 0&&(e.channel=t.texCoord),t.offset!==void 0&&e.offset.fromArray(t.offset),t.rotation!==void 0&&(e.rotation=t.rotation),t.scale!==void 0&&e.repeat.fromArray(t.scale),t.rotation!==void 0){let t=Math.cos(e.rotation),n=Math.sin(e.rotation);e.matrix.set(e.repeat.x*t,e.repeat.y*n,e.offset.x,-e.repeat.x*n,e.repeat.y*t,e.offset.y,0,0,1),e.matrixAutoUpdate=!1}return e.needsUpdate=!0,e}},ir=class{constructor(){this.name=J.KHR_MESH_QUANTIZATION}},ar=class extends Ee{constructor(e,t,n,r){super(e,t,n,r)}copySampleValue_(e){let t=this.resultBuffer,n=this.sampleValues,r=this.valueSize,i=e*r*3+r;for(let e=0;e!==r;e++)t[e]=n[i+e];return t}interpolate_(e,t,n,r){let i=this.resultBuffer,a=this.sampleValues,o=this.valueSize,s=o*2,c=o*3,l=r-t,u=(n-t)/l,d=u*u,f=d*u,p=e*c,m=p-c,h=-2*f+3*d,g=f-d,_=1-h,v=g-d+u;for(let e=0;e!==o;e++){let t=a[m+e+o],n=a[m+e+s]*l,r=a[p+e+o],c=a[p+e]*l;i[e]=_*t+v*n+h*r+g*c}return i}},or=new en,sr=class extends ar{interpolate_(e,t,n,r){let i=super.interpolate_(e,t,n,r);return or.fromArray(i).normalize().toArray(i),i}},cr={FLOAT:5126,FLOAT_MAT3:35675,FLOAT_MAT4:35676,FLOAT_VEC2:35664,FLOAT_VEC3:35665,FLOAT_VEC4:35666,LINEAR:9729,REPEAT:10497,SAMPLER_2D:35678,POINTS:0,LINES:1,LINE_LOOP:2,LINE_STRIP:3,TRIANGLES:4,TRIANGLE_STRIP:5,TRIANGLE_FAN:6,UNSIGNED_BYTE:5121,UNSIGNED_SHORT:5123},lr={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array},ur={9728:Jt,9729:Pe,9984:nt,9985:Le,9986:Xe,9987:je},dr={33071:cn,33648:yt,10497:oe},fr={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT2:4,MAT3:9,MAT4:16},pr={POSITION:`position`,NORMAL:`normal`,TANGENT:`tangent`,TEXCOORD_0:`uv`,TEXCOORD_1:`uv1`,TEXCOORD_2:`uv2`,TEXCOORD_3:`uv3`,COLOR_0:`color`,WEIGHTS_0:`skinWeight`,JOINTS_0:`skinIndex`},mr={scale:`scale`,translation:`position`,rotation:`quaternion`,weights:`morphTargetInfluences`},hr={CUBICSPLINE:void 0,LINEAR:Ce,STEP:E},gr={OPAQUE:`OPAQUE`,MASK:`MASK`,BLEND:`BLEND`};function _r(e){return e.DefaultMaterial===void 0&&(e.DefaultMaterial=new qe({color:0xffffff,emissive:0,metalness:1,roughness:1,transparent:!1,depthTest:!0,side:0})),e.DefaultMaterial}function vr(e,t,n){for(let r in n.extensions)e[r]===void 0&&(t.userData.gltfExtensions=t.userData.gltfExtensions||{},t.userData.gltfExtensions[r]=n.extensions[r])}function yr(e,t){t.extras!==void 0&&(typeof t.extras==`object`?Object.assign(e.userData,t.extras):console.warn(`THREE.GLTFLoader: Ignoring primitive type .extras, `+t.extras))}function br(e,t,n){let r=!1,i=!1,a=!1;for(let e=0,n=t.length;e<n;e++){let n=t[e];if(n.POSITION!==void 0&&(r=!0),n.NORMAL!==void 0&&(i=!0),n.COLOR_0!==void 0&&(a=!0),r&&i&&a)break}if(!r&&!i&&!a)return Promise.resolve(e);let o=[],s=[],c=[];for(let l=0,u=t.length;l<u;l++){let u=t[l];if(r){let t=u.POSITION===void 0?e.attributes.position:n.getDependency(`accessor`,u.POSITION);o.push(t)}if(i){let t=u.NORMAL===void 0?e.attributes.normal:n.getDependency(`accessor`,u.NORMAL);s.push(t)}if(a){let t=u.COLOR_0===void 0?e.attributes.color:n.getDependency(`accessor`,u.COLOR_0);c.push(t)}}return Promise.all([Promise.all(o),Promise.all(s),Promise.all(c)]).then(function(t){let n=t[0],o=t[1],s=t[2];return r&&(e.morphAttributes.position=n),i&&(e.morphAttributes.normal=o),a&&(e.morphAttributes.color=s),e.morphTargetsRelative=!0,e})}function xr(e,t){if(e.updateMorphTargets(),t.weights!==void 0)for(let n=0,r=t.weights.length;n<r;n++)e.morphTargetInfluences[n]=t.weights[n];if(t.extras&&Array.isArray(t.extras.targetNames)){let n=t.extras.targetNames;if(e.morphTargetInfluences.length===n.length){e.morphTargetDictionary={};for(let t=0,r=n.length;t<r;t++)e.morphTargetDictionary[n[t]]=t}else console.warn(`THREE.GLTFLoader: Invalid extras.targetNames length. Ignoring names.`)}}function Sr(e){let t,n=e.extensions&&e.extensions[J.KHR_DRACO_MESH_COMPRESSION];if(t=n?`draco:`+n.bufferView+`:`+n.indices+`:`+Cr(n.attributes):e.indices+`:`+Cr(e.attributes)+`:`+e.mode,e.targets!==void 0)for(let n=0,r=e.targets.length;n<r;n++)t+=`:`+Cr(e.targets[n]);return t}function Cr(e){let t=``,n=Object.keys(e).sort();for(let r=0,i=n.length;r<i;r++)t+=n[r]+`:`+e[n[r]]+`;`;return t}function wr(e){switch(e){case Int8Array:return 1/127;case Uint8Array:return 1/255;case Int16Array:return 1/32767;case Uint16Array:return 1/65535;default:throw Error(`THREE.GLTFLoader: Unsupported normalized accessor component type.`)}}function Tr(e){return e.search(/\.jpe?g($|\?)/i)>0||e.search(/^data\:image\/jpeg/)===0?`image/jpeg`:e.search(/\.webp($|\?)/i)>0||e.search(/^data\:image\/webp/)===0?`image/webp`:e.search(/\.ktx2($|\?)/i)>0||e.search(/^data\:image\/ktx2/)===0?`image/ktx2`:`image/png`}var Er=new G,Dr=class{constructor(e={},t={}){this.json=e,this.extensions={},this.plugins={},this.options=t,this.cache=new Mn,this.associations=new Map,this.primitiveCache={},this.nodeCache={},this.meshCache={refs:{},uses:{}},this.cameraCache={refs:{},uses:{}},this.lightCache={refs:{},uses:{}},this.sourceCache={},this.textureCache={},this.nodeNamesUsed={};let n=!1,r=-1,i=!1,a=-1;if(typeof navigator<`u`&&navigator.userAgent!==void 0){let e=navigator.userAgent;n=/^((?!chrome|android).)*safari/i.test(e)===!0;let t=e.match(/Version\/(\d+)/);r=n&&t?parseInt(t[1],10):-1,i=e.indexOf(`Firefox`)>-1,a=i?e.match(/Firefox\/([0-9]+)\./)[1]:-1}typeof createImageBitmap>`u`||n&&r<17||i&&a<98?(this.textureLoader=new s(this.options.manager),this.textureLoader.setPriority(this.options.priority),this.textureLoader.setCache(this.options.cache)):(this.textureLoader=new ue(this.options.manager),this.textureLoader.setPriority(this.options.priority),this.textureLoader.setCache(this.options.cache)),this.textureLoader.setCrossOrigin(this.options.crossOrigin),this.textureLoader.setWithCredentials(this.options.withCredentials),this.textureLoader.setRequestHeader(this.options.requestHeader),this.fileLoader=new m(this.options.manager),this.fileLoader.setPriority(this.options.priority),this.fileLoader.setCache(this.options.cache),this.fileLoader.setResponseType(`arraybuffer`),(this.options.withCredentials||this.options.crossOrigin===`use-credentials`)&&this.fileLoader.setWithCredentials(!0)}setExtensions(e){this.extensions=e}setPlugins(e){this.plugins=e}parse(e,t){let n=this,r=this.json,i=this.extensions;this.cache.removeAll(),this.nodeCache={},this._invokeAll(function(e){return e._markDefs&&e._markDefs()}),Promise.all(this._invokeAll(function(e){return e.beforeRoot&&e.beforeRoot()})).then(function(){return Promise.all([n.getDependencies(`scene`),n.getDependencies(`animation`),n.getDependencies(`camera`)])}).then(function(t){let a={scene:t[0][r.scene||0],scenes:t[0],animations:t[1],cameras:t[2],asset:r.asset,parser:n,userData:{}};return vr(i,a,r),yr(a,r),Promise.all(n._invokeAll(function(e){return e.afterRoot&&e.afterRoot(a)})).then(function(){for(let e of a.scenes)e.updateMatrixWorld();e(a)})}).catch(t)}_markDefs(){let e=this.json.nodes||[],t=this.json.skins||[],n=this.json.meshes||[];for(let n=0,r=t.length;n<r;n++){let r=t[n].joints;for(let t=0,n=r.length;t<n;t++)e[r[t]].isBone=!0}for(let t=0,r=e.length;t<r;t++){let r=e[t];r.mesh!==void 0&&(this._addNodeRef(this.meshCache,r.mesh),r.skin!==void 0&&(n[r.mesh].isSkinnedMesh=!0)),r.camera!==void 0&&this._addNodeRef(this.cameraCache,r.camera)}}_addNodeRef(e,t){t!==void 0&&(e.refs[t]===void 0&&(e.refs[t]=e.uses[t]=0),e.refs[t]++)}_getNodeRef(e,t,n){if(e.refs[t]<=1)return n;let r=n.clone(),i=(e,t)=>{let n=this.associations.get(e);n!=null&&this.associations.set(t,n);for(let[n,r]of e.children.entries())i(r,t.children[n])};return i(n,r),r.name+=`_instance_`+e.uses[t]++,r}_invokeOne(e){let t=Object.values(this.plugins);t.push(this);for(let n=0;n<t.length;n++){let r=e(t[n]);if(r)return r}return null}_invokeAll(e){let t=Object.values(this.plugins);t.unshift(this);let n=[];for(let r=0;r<t.length;r++){let i=e(t[r]);i&&n.push(i)}return n}getDependency(e,t){let n=e+`:`+t,r=this.cache.get(n);if(!r){switch(e){case`scene`:r=this.loadScene(t);break;case`node`:r=this._invokeOne(function(e){return e.loadNode&&e.loadNode(t)});break;case`mesh`:r=this._invokeOne(function(e){return e.loadMesh&&e.loadMesh(t)});break;case`accessor`:r=this.loadAccessor(t);break;case`bufferView`:r=this._invokeOne(function(e){return e.loadBufferView&&e.loadBufferView(t)});break;case`buffer`:r=this.loadBuffer(t);break;case`material`:r=this._invokeOne(function(e){return e.loadMaterial&&e.loadMaterial(t)});break;case`texture`:r=this._invokeOne(function(e){return e.loadTexture&&e.loadTexture(t)});break;case`skin`:r=this.loadSkin(t);break;case`animation`:r=this._invokeOne(function(e){return e.loadAnimation&&e.loadAnimation(t)});break;case`camera`:r=this.loadCamera(t);break;default:if(r=this._invokeOne(function(n){return n!=this&&n.getDependency&&n.getDependency(e,t)}),!r)throw Error(`Unknown type: `+e)}this.cache.add(n,r)}return r}getDependencies(e){let t=this.cache.get(e);if(!t){let n=this,r=this.json[e+(e===`mesh`?`es`:`s`)]||[];t=Promise.all(r.map(function(t,r){return n.getDependency(e,r)})),this.cache.add(e,t)}return t}loadBuffer(e){let t=this.json.buffers[e],n=this.fileLoader;if(t.type&&t.type!==`arraybuffer`)throw Error(`THREE.GLTFLoader: `+t.type+` buffer type is not supported.`);if(t.uri===void 0&&e===0)return Promise.resolve(this.extensions[J.KHR_BINARY_GLTF].body);let r=this.options;return new Promise(function(e,i){n.load(Qe.resolveURL(t.uri,r.path),e,void 0,function(){i(Error(`THREE.GLTFLoader: Failed to load buffer "`+t.uri+`".`))})})}loadBufferView(e){let t=this.json.bufferViews[e];return this.getDependency(`buffer`,t.buffer).then(function(e){let n=t.byteLength||0,r=t.byteOffset||0;return e.slice(r,r+n)})}loadAccessor(e){let t=this,n=this.json,r=this.json.accessors[e];if(r.bufferView===void 0&&r.sparse===void 0){let e=fr[r.type],t=lr[r.componentType],n=r.normalized===!0,i=new t(r.count*e);return Promise.resolve(new lt(i,e,n))}let i=[];return r.bufferView===void 0?i.push(null):i.push(this.getDependency(`bufferView`,r.bufferView)),r.sparse!==void 0&&(i.push(this.getDependency(`bufferView`,r.sparse.indices.bufferView)),i.push(this.getDependency(`bufferView`,r.sparse.values.bufferView))),Promise.all(i).then(function(e){let i=e[0],a=fr[r.type],o=lr[r.componentType],s=o.BYTES_PER_ELEMENT,l=s*a,u=r.byteOffset||0,d=r.bufferView===void 0?void 0:n.bufferViews[r.bufferView].byteStride,f=r.normalized===!0,p,m;if(d&&d!==l){let e=Math.floor(u/d),n=`InterleavedBuffer:`+r.bufferView+`:`+r.componentType+`:`+e+`:`+r.count,l=t.cache.get(n);l||(p=new o(i,e*d,r.count*d/s),l=new dn(p,d/s),t.cache.add(n,l)),m=new c(l,a,u%d/s,f)}else p=i===null?new o(r.count*a):new o(i,u,r.count*a),m=new lt(p,a,f);if(r.sparse!==void 0){let t=fr.SCALAR,n=lr[r.sparse.indices.componentType],s=r.sparse.indices.byteOffset||0,c=r.sparse.values.byteOffset||0,l=new n(e[1],s,r.sparse.count*t),u=new o(e[2],c,r.sparse.count*a);i!==null&&(m=new lt(m.array.slice(),m.itemSize,m.normalized)),m.normalized=!1;for(let e=0,t=l.length;e<t;e++){let t=l[e];if(m.setX(t,u[e*a]),a>=2&&m.setY(t,u[e*a+1]),a>=3&&m.setZ(t,u[e*a+2]),a>=4&&m.setW(t,u[e*a+3]),a>=5)throw Error(`THREE.GLTFLoader: Unsupported itemSize in sparse BufferAttribute.`)}m.normalized=f}return m})}loadTexture(e){let t=this.json,n=this.options,r=t.textures[e].source,i=t.images[r],a=this.textureLoader;if(i.uri){let e=n.manager.getHandler(i.uri);e!==null&&(a=e)}return this.loadTextureImage(e,r,a)}loadTextureImage(e,t,n){let r=this,i=this.json,a=i.textures[e],o=i.images[t],s=(o.uri||o.bufferView)+`:`+a.sampler;if(this.textureCache[s])return this.textureCache[s];let c=this.loadImageSource(t,n).then(function(t){t.flipY=!1,t.name=a.name||o.name||``,t.name===``&&typeof o.uri==`string`&&o.uri.startsWith(`data:image/`)===!1&&(t.name=o.uri);let n=(i.samplers||{})[a.sampler]||{};return t.magFilter=ur[n.magFilter]||1006,t.minFilter=ur[n.minFilter]||1008,t.wrapS=dr[n.wrapS]||1e3,t.wrapT=dr[n.wrapT]||1e3,t.generateMipmaps=!t.isCompressedTexture&&t.minFilter!==1003&&t.minFilter!==1006,r.associations.set(t,{textures:e}),t}).catch(function(){return null});return this.textureCache[s]=c,c}loadImageSource(e,t){let n=this,r=this.json,i=this.options;if(this.sourceCache[e]!==void 0)return this.sourceCache[e].then(e=>e.clone());let a=r.images[e],o=self.URL||self.webkitURL,s=a.uri||``,c=!1,l;if(t.isKTX2Loader===!0&&a.bufferView!==void 0)l=n.getDependency(`bufferView`,a.bufferView).then(function(e){return new Promise(function(n,r){t.parse(e,n,r)})});else{if(a.bufferView!==void 0)s=n.getDependency(`bufferView`,a.bufferView).then(function(e){c=!0;let t=new Blob([e],{type:a.mimeType});return s=o.createObjectURL(t),s});else if(a.uri===void 0)throw Error(`THREE.GLTFLoader: Image `+e+` is missing URI and bufferView`);l=Promise.resolve(s).then(function(e){return new Promise(function(n,r){let a=n;t.isImageBitmapLoader===!0&&(a=function(e){let t=new un(e);t.needsUpdate=!0,n(t)}),t.load(Qe.resolveURL(e,i.path),a,void 0,r)})})}let u=l.then(function(e){return c===!0&&o.revokeObjectURL(s),yr(e,a),e.userData.mimeType=a.mimeType||Tr(a.uri),e}).catch(function(e){throw console.error(`THREE.GLTFLoader: Couldn't load texture`,s),e});return this.sourceCache[e]=u,u}assignTexture(e,t,n,r){let i=this;return this.getDependency(`texture`,n.index).then(function(a){if(!a)return null;if(n.texCoord!==void 0&&n.texCoord>0&&(a=a.clone(),a.channel=n.texCoord),i.extensions[J.KHR_TEXTURE_TRANSFORM]){let e=n.extensions===void 0?void 0:n.extensions[J.KHR_TEXTURE_TRANSFORM];if(e){let t=i.associations.get(a);a=i.extensions[J.KHR_TEXTURE_TRANSFORM].extendTexture(a,e),i.associations.set(a,t)}}return r!==void 0&&(a.colorSpace=r),e[t]=a,a})}assignFinalMaterial(e){let t=e.geometry,n=e.material,r=t.attributes.tangent===void 0,i=t.attributes.color!==void 0,a=t.attributes.normal===void 0;if(e.isPoints){let e=`PointsMaterial:`+n.uuid,t=this.cache.get(e);t||(t=new _e,Wt.prototype.copy.call(t,n),t.color.copy(n.color),t.map=n.map,t.sizeAttenuation=!1,this.cache.add(e,t)),n=t}else if(e.isLine){let e=`LineBasicMaterial:`+n.uuid,t=this.cache.get(e);t||(t=new P,Wt.prototype.copy.call(t,n),t.color.copy(n.color),t.map=n.map,this.cache.add(e,t)),n=t}if(r||i||a){let e=`ClonedMaterial:`+n.uuid+`:`;r&&(e+=`derivative-tangents:`),i&&(e+=`vertex-colors:`),a&&(e+=`flat-shading:`);let t=this.cache.get(e);t||(t=n.clone(),i&&(t.vertexColors=!0),a&&(t.flatShading=!0),r&&(t.normalScale&&(t.normalScale.y*=-1),t.clearcoatNormalScale&&(t.clearcoatNormalScale.y*=-1)),this.cache.add(e,t),this.associations.set(t,this.associations.get(n))),n=t}e.material=n}getMaterialType(){return qe}loadMaterial(e){let t=this,n=this.json,r=this.extensions,a=n.materials[e],o,s={},c=a.extensions||{},l=[];if(c[J.KHR_MATERIALS_UNLIT]){let e=r[J.KHR_MATERIALS_UNLIT];o=e.getMaterialType(),l.push(e.extendParams(s,a,t))}else{let n=a.pbrMetallicRoughness||{};if(s.color=new U(1,1,1),s.opacity=1,Array.isArray(n.baseColorFactor)){let e=n.baseColorFactor;s.color.setRGB(e[0],e[1],e[2],fe),s.opacity=e[3]}n.baseColorTexture!==void 0&&l.push(t.assignTexture(s,`map`,n.baseColorTexture,i)),s.metalness=n.metallicFactor===void 0?1:n.metallicFactor,s.roughness=n.roughnessFactor===void 0?1:n.roughnessFactor,n.metallicRoughnessTexture!==void 0&&(l.push(t.assignTexture(s,`metalnessMap`,n.metallicRoughnessTexture)),l.push(t.assignTexture(s,`roughnessMap`,n.metallicRoughnessTexture))),o=this._invokeOne(function(t){return t.getMaterialType&&t.getMaterialType(e)}),l.push(Promise.all(this._invokeAll(function(t){return t.extendMaterialParams&&t.extendMaterialParams(e,s)})))}a.doubleSided===!0&&(s.side=2);let u=a.alphaMode||gr.OPAQUE;if(u===gr.BLEND?(s.transparent=!0,s.depthWrite=!1):(s.transparent=!1,u===gr.MASK&&(s.alphaTest=a.alphaCutoff===void 0?.5:a.alphaCutoff)),a.normalTexture!==void 0&&o!==He&&(l.push(t.assignTexture(s,`normalMap`,a.normalTexture)),s.normalScale=new V(1,1),a.normalTexture.scale!==void 0)){let e=a.normalTexture.scale;s.normalScale.set(e,e)}if(a.occlusionTexture!==void 0&&o!==He&&(l.push(t.assignTexture(s,`aoMap`,a.occlusionTexture)),a.occlusionTexture.strength!==void 0&&(s.aoMapIntensity=a.occlusionTexture.strength)),a.emissiveFactor!==void 0&&o!==He){let e=a.emissiveFactor;s.emissive=new U().setRGB(e[0],e[1],e[2],fe)}return a.emissiveTexture!==void 0&&o!==He&&l.push(t.assignTexture(s,`emissiveMap`,a.emissiveTexture,i)),Promise.all(l).then(function(){let n=new o(s);return a.name&&(n.name=a.name),yr(n,a),t.associations.set(n,{materials:e}),a.extensions&&vr(r,n,a),n})}createUniqueName(e){let t=u.sanitizeNodeName(e||``);return t in this.nodeNamesUsed?t+`_`+ ++this.nodeNamesUsed[t]:(this.nodeNamesUsed[t]=0,t)}loadGeometries(e){let t=this,n=this.extensions,r=this.primitiveCache;function i(e){return n[J.KHR_DRACO_MESH_COMPRESSION].decodePrimitive(e,t).then(function(n){return kr(n,e,t)})}let a=[];for(let n=0,o=e.length;n<o;n++){let o=e[n],s=Sr(o),c=r[s];if(c)a.push(c.promise);else{let e;e=o.extensions&&o.extensions[J.KHR_DRACO_MESH_COMPRESSION]?i(o):kr(new ot,o,t),o.mode===cr.TRIANGLE_STRIP?e=e.then(e=>On(e,1)):o.mode===cr.TRIANGLE_FAN&&(e=e.then(e=>On(e,2))),r[s]={primitive:o,promise:e},a.push(e)}}return Promise.all(a)}loadMesh(e){let t=this,n=this.json,r=this.extensions,i=n.meshes[e],a=i.primitives,o=[];for(let e=0,t=a.length;e<t;e++){let t=a[e].material===void 0?_r(this.cache):this.getDependency(`material`,a[e].material);o.push(t)}return o.push(t.loadGeometries(a)),Promise.all(o).then(async function(n){let o=n.slice(0,n.length-1),s=n[n.length-1],c=[];for(let n=0,l=s.length;n<l;n++){let l=s[n],u=a[n],d,f=o[n];if(u.mode===cr.TRIANGLES||u.mode===cr.TRIANGLE_STRIP||u.mode===cr.TRIANGLE_FAN||u.mode===void 0){let e=i.isSkinnedMesh===!0,t=l.hasAttribute(`skinIndex`)&&l.hasAttribute(`skinWeight`);e&&t===!1&&console.warn(`THREE.GLTFLoader: Missing skinIndex or skinWeight attributes. Skinning disabled.`),d=e&&t?new O(l,f):new W(l,f),d.isSkinnedMesh===!0&&d.normalizeSkinWeights()}else if(u.mode===cr.LINES)d=new M(l,f);else if(u.mode===cr.LINE_STRIP)d=new Oe(l,f);else if(u.mode===cr.LINE_LOOP)d=new It(l,f);else if(u.mode===cr.POINTS)d=new rn(l,f);else throw Error(`THREE.GLTFLoader: Primitive mode unsupported: `+u.mode);Object.keys(d.geometry.morphAttributes).length>0&&xr(d,i),d.name=t.createUniqueName(i.name||`mesh_`+e),yr(d,i),u.extensions&&vr(r,d,u),t.assignFinalMaterial(d),c.push(d)}for(let n=0,r=c.length;n<r;n++)t.associations.set(c[n],{meshes:e,primitives:n});if(c.length===1)return i.extensions&&vr(r,c[0],i),c[0];let l=new z;i.extensions&&vr(r,l,i),t.associations.set(l,{meshes:e});for(let e=0,t=c.length;e<t;e++)l.add(c[e]);return l})}loadCamera(e){let t,n=this.json.cameras[e],r=n[n.type];if(!r)console.warn(`THREE.GLTFLoader: Missing camera parameters.`);else return n.type===`perspective`?t=new ze(Tt.radToDeg(r.yfov),r.aspectRatio||1,r.znear||1,r.zfar||2e6):n.type===`orthographic`&&(t=new ct(-r.xmag,r.xmag,r.ymag,-r.ymag,r.znear,r.zfar)),n.name&&(t.name=this.createUniqueName(n.name)),yr(t,n),Promise.resolve(t)}loadSkin(e){let t=this.json.skins[e],n=[];for(let e=0,r=t.joints.length;e<r;e++)n.push(this._loadNodeShallow(t.joints[e]));return t.inverseBindMatrices===void 0?n.push(null):n.push(this.getDependency(`accessor`,t.inverseBindMatrices)),Promise.all(n).then(function(e){let n=e.pop(),r=e,i=[],a=[];for(let e=0,o=r.length;e<o;e++){let o=r[e];if(o){i.push(o);let t=new G;n!==null&&t.fromArray(n.array,e*16),a.push(t)}else console.warn(`THREE.GLTFLoader: Joint "%s" could not be found.`,t.joints[e])}return new y(i,a)})}loadAnimation(e){let t=this.json,n=this,r=t.animations[e],i=r.name?r.name:`animation_`+e,a=[],o=[],s=[],c=[],l=[];for(let e=0,t=r.channels.length;e<t;e++){let t=r.channels[e],n=r.samplers[t.sampler],i=t.target,u=i.node,d=r.parameters===void 0?n.input:r.parameters[n.input],f=r.parameters===void 0?n.output:r.parameters[n.output];i.node!==void 0&&(a.push(this.getDependency(`node`,u)),o.push(this.getDependency(`accessor`,d)),s.push(this.getDependency(`accessor`,f)),c.push(n),l.push(i))}return Promise.all([Promise.all(a),Promise.all(o),Promise.all(s),Promise.all(c),Promise.all(l)]).then(function(e){let t=e[0],a=e[1],o=e[2],s=e[3],c=e[4],l=[];for(let e=0,r=t.length;e<r;e++){let r=t[e],i=a[e],u=o[e],d=s[e],f=c[e];if(r===void 0)continue;r.updateMatrix&&r.updateMatrix();let p=n._createAnimationTracks(r,i,u,d,f);if(p)for(let e=0;e<p.length;e++)l.push(p[e])}let u=new Ze(i,void 0,l);return yr(u,r),u})}createNodeMesh(e){let t=this.json,n=this,r=t.nodes[e];return r.mesh===void 0?null:n.getDependency(`mesh`,r.mesh).then(function(e){let t=n._getNodeRef(n.meshCache,r.mesh,e);return r.weights!==void 0&&t.traverse(function(e){if(e.isMesh)for(let t=0,n=r.weights.length;t<n;t++)e.morphTargetInfluences[t]=r.weights[t]}),t})}loadNode(e){let t=this.json,n=this,r=t.nodes[e],i=n._loadNodeShallow(e),a=[],o=r.children||[];for(let e=0,t=o.length;e<t;e++)a.push(n.getDependency(`node`,o[e]));let s=r.skin===void 0?Promise.resolve(null):n.getDependency(`skin`,r.skin);return Promise.all([i,Promise.all(a),s]).then(function(e){let t=e[0],n=e[1],r=e[2];r!==null&&t.traverse(function(e){e.isSkinnedMesh&&e.bind(r,Er)});for(let e=0,r=n.length;e<r;e++)t.add(n[e]);if(t.userData.pivot!==void 0&&n.length>0){let e=t.userData.pivot,r=n[0];t.pivot=new H().fromArray(e),t.position.x-=e[0],t.position.y-=e[1],t.position.z-=e[2],r.position.set(0,0,0),delete t.userData.pivot}return t})}_loadNodeShallow(e){let t=this.json,n=this.extensions,r=this;if(this.nodeCache[e]!==void 0)return this.nodeCache[e];let i=t.nodes[e],a=i.name?r.createUniqueName(i.name):``,o=[],s=r._invokeOne(function(t){return t.createNodeMesh&&t.createNodeMesh(e)});return s&&o.push(s),i.camera!==void 0&&o.push(r.getDependency(`camera`,i.camera).then(function(e){return r._getNodeRef(r.cameraCache,i.camera,e)})),r._invokeAll(function(t){return t.createNodeAttachment&&t.createNodeAttachment(e)}).forEach(function(e){o.push(e)}),this.nodeCache[e]=Promise.all(o).then(function(t){let o;if(o=i.isBone===!0?new rt:t.length>1?new z:t.length===1?t[0]:new St,o!==t[0])for(let e=0,n=t.length;e<n;e++)o.add(t[e]);if(i.name&&(o.userData.name=i.name,o.name=a),yr(o,i),i.extensions&&vr(n,o,i),i.matrix!==void 0){let e=new G;e.fromArray(i.matrix),o.applyMatrix4(e)}else i.translation!==void 0&&o.position.fromArray(i.translation),i.rotation!==void 0&&o.quaternion.fromArray(i.rotation),i.scale!==void 0&&o.scale.fromArray(i.scale);if(!r.associations.has(o))r.associations.set(o,{});else if(i.mesh!==void 0&&r.meshCache.refs[i.mesh]>1){let e=r.associations.get(o);r.associations.set(o,{...e})}return r.associations.get(o).nodes=e,o}),this.nodeCache[e]}loadScene(e){let t=this.extensions,n=this.json.scenes[e],r=this,i=new z;n.name&&(i.name=r.createUniqueName(n.name)),yr(i,n),n.extensions&&vr(t,i,n);let a=n.nodes||[],o=[];for(let e=0,t=a.length;e<t;e++)o.push(r.getDependency(`node`,a[e]));return Promise.all(o).then(function(e){for(let t=0,n=e.length;t<n;t++){let n=e[t];n.parent===null?i.add(n):i.add(kn(n))}return r.associations=(e=>{let t=new Map;for(let[e,n]of r.associations)(e instanceof Wt||e instanceof un)&&t.set(e,n);return e.traverse(e=>{let n=r.associations.get(e);n!=null&&t.set(e,n)}),t})(i),i})}_createAnimationTracks(e,t,n,r,i){let a=[],o=e.name?e.name:e.uuid,s=[];function c(e){e.morphTargetInfluences&&s.push(e.name?e.name:e.uuid)}mr[i.path]===mr.weights?(c(e),e.isGroup&&e.children.forEach(c)):s.push(o);let l;switch(mr[i.path]){case mr.weights:l=Mt;break;case mr.rotation:l=be;break;case mr.translation:case mr.scale:l=ee;break;default:l=n.itemSize===1?Mt:ee}let u=r.interpolation===void 0?Ce:hr[r.interpolation],d=this._getArrayFromAccessor(n);for(let e=0,n=s.length;e<n;e++){let n=new l(s[e]+`.`+mr[i.path],t.array,d,u);r.interpolation===`CUBICSPLINE`&&this._createCubicSplineTrackInterpolant(n),a.push(n)}return a}_getArrayFromAccessor(e){let t=e.array;if(e.normalized){let e=wr(t.constructor),n=new Float32Array(t.length);for(let r=0,i=t.length;r<i;r++)n[r]=t[r]*e;t=n}return t}_createCubicSplineTrackInterpolant(e){e.createInterpolant=function(e){return new(this instanceof be?sr:ar)(this.times,this.values,this.getValueSize()/3,e)},e.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline=!0}};function Or(e,t,n){let r=t.attributes,i=new Nt;if(r.POSITION!==void 0){let e=n.json.accessors[r.POSITION],t=e.min,a=e.max;if(t!==void 0&&a!==void 0){if(i.set(new H(t[0],t[1],t[2]),new H(a[0],a[1],a[2])),e.normalized){let t=wr(lr[e.componentType]);i.min.multiplyScalar(t),i.max.multiplyScalar(t)}}else{console.warn(`THREE.GLTFLoader: Missing min/max properties for accessor POSITION.`);return}}else return;let a=t.targets;if(a!==void 0){let e=new H,t=new H;for(let r=0,i=a.length;r<i;r++){let i=a[r];if(i.POSITION!==void 0){let r=n.json.accessors[i.POSITION],a=r.min,o=r.max;if(a!==void 0&&o!==void 0){if(t.setX(Math.max(Math.abs(a[0]),Math.abs(o[0]))),t.setY(Math.max(Math.abs(a[1]),Math.abs(o[1]))),t.setZ(Math.max(Math.abs(a[2]),Math.abs(o[2]))),r.normalized){let e=wr(lr[r.componentType]);t.multiplyScalar(e)}e.max(t)}else console.warn(`THREE.GLTFLoader: Missing min/max properties for accessor POSITION.`)}}i.expandByVector(e)}e.boundingBox=i;let o=new te;i.getCenter(o.center),o.radius=i.min.distanceTo(i.max)/2,e.boundingSphere=o}function kr(e,t,n){let r=t.attributes,i=[];function a(t,r){return n.getDependency(`accessor`,t).then(function(t){e.setAttribute(r,t)})}for(let t in r){let n=pr[t]||t.toLowerCase();n in e.attributes||i.push(a(r[t],n))}if(t.indices!==void 0&&!e.index){let r=n.getDependency(`accessor`,t.indices).then(function(t){e.setIndex(t)});i.push(r)}return an.workingColorSpace!==`srgb-linear`&&`COLOR_0`in r&&console.warn(`THREE.GLTFLoader: Converting vertex colors from "srgb-linear" to "${an.workingColorSpace}" not supported.`),yr(e,t),Or(e,t,n),Promise.all(i).then(function(){return t.targets===void 0?e:br(e,t.targets,n)})}var Ar=(function(){var e=`b9H79Tebbbe8Fv9Gbb9Gvuuuuueu9Giuuub9Geueu9Giuuueuixkbeeeddddillviebeoweuecj:Gdkr;Neqo9TW9T9VV95dbH9F9F939H79T9F9J9H229F9Jt9VV7bb8A9TW79O9V9Wt9F9KW9J9V9KW9wWVtW949c919M9MWVbeY9TW79O9V9Wt9F9KW9J9V9KW69U9KW949c919M9MWVbdE9TW79O9V9Wt9F9KW9J9V9KW69U9KW949tWG91W9U9JWbiL9TW79O9V9Wt9F9KW9J9V9KWS9P2tWV9p9JtblK9TW79O9V9Wt9F9KW9J9V9KWS9P2tWV9r919HtbvL9TW79O9V9Wt9F9KW9J9V9KWS9P2tWVT949WboY9TW79O9V9Wt9F9KW9J9V9KWS9P2tWVJ9V29VVbrl79IV9Rbwq:VZkdbk:XYi5ud9:du8Jjjjjbcj;kb9Rgv8Kjjjjbc9:hodnalTmbcuhoaiRbbgrc;WeGc:Ge9hmbarcsGgwce0mbc9:hoalcufadcd4cbawEgDadfgrcKcaawEgqaraq0Egk6mbaicefhxcj;abad9Uc;WFbGcjdadca0EhmaialfgPar9Rgoadfhsavaoadz:jjjjbgzceVhHcbhOdndninaeaO9nmeaPax9RaD6mdamaeaO9RaOamfgoae6EgAcsfglc9WGhCabaOad2fhXaAcethQaxaDfhiaOaeaoaeao6E9RhLalcl4cifcd4hKazcj;cbfaAfhYcbh8AazcjdfhEaHh3incbh5dnawTmbaxa8Acd4fRbbh5kcbh8Eazcj;cbfhqinaih8Fdndndndna5a8Ecet4ciGgoc9:fPdebdkaPa8F9RaA6mrazcj;cbfa8EaA2fa8FaAz:jjjjb8Aa8FaAfhixdkazcj;cbfa8EaA2fcbaAz:kjjjb8Aa8FhixekaPa8F9RaK6mva8FaKfhidnaCTmbaPai9RcK6mbaocdtc:q:G:cjbfcj:G:cjbawEhaczhrcbhlinargoc9Wfghaqfhrdndndndndndnaaa8Fahco4fRbbalcoG4ciGcdtfydbPDbedvivvvlvkar9cb83bwar9cb83bbxlkarcbaiRbdai8Xbb9c:c:qj:bw9:9c:q;c1:I1e:d9c:b:c:e1z9:gg9cjjjjjz:dg8J9qE86bbaqaofgrcGfcbaicdfa8J9c8N1:NfghRbbag9cjjjjjw:dg8J9qE86bbarcVfcbaha8J9c8M1:NfghRbbag9cjjjjjl:dg8J9qE86bbarc7fcbaha8J9c8L1:NfghRbbag9cjjjjjd:dg8J9qE86bbarctfcbaha8J9c8K1:NfghRbbag9cjjjjje:dg8J9qE86bbarc91fcbaha8J9c8J1:NfghRbbag9cjjjj;ab:dg8J9qE86bbarc4fcbaha8J9cg1:NfghRbbag9cjjjja:dg8J9qE86bbarc93fcbaha8J9ch1:NfghRbbag9cjjjjz:dgg9qE86bbarc94fcbahag9ca1:NfghRbbai8Xbe9c:c:qj:bw9:9c:q;c1:I1e:d9c:b:c:e1z9:gg9cjjjjjz:dg8J9qE86bbarc95fcbaha8J9c8N1:NfgiRbbag9cjjjjjw:dg8J9qE86bbarc96fcbaia8J9c8M1:NfgiRbbag9cjjjjjl:dg8J9qE86bbarc97fcbaia8J9c8L1:NfgiRbbag9cjjjjjd:dg8J9qE86bbarc98fcbaia8J9c8K1:NfgiRbbag9cjjjjje:dg8J9qE86bbarc99fcbaia8J9c8J1:NfgiRbbag9cjjjj;ab:dg8J9qE86bbarc9:fcbaia8J9cg1:NfgiRbbag9cjjjja:dg8J9qE86bbarcufcbaia8J9ch1:NfgiRbbag9cjjjjz:dgg9qE86bbaiag9ca1:NfhixikaraiRblaiRbbghco4g8Ka8KciSg8KE86bbaqaofgrcGfaiclfa8Kfg8KRbbahcl4ciGg8La8LciSg8LE86bbarcVfa8Ka8Lfg8KRbbahcd4ciGg8La8LciSg8LE86bbarc7fa8Ka8Lfg8KRbbahciGghahciSghE86bbarctfa8Kahfg8KRbbaiRbeghco4g8La8LciSg8LE86bbarc91fa8Ka8Lfg8KRbbahcl4ciGg8La8LciSg8LE86bbarc4fa8Ka8Lfg8KRbbahcd4ciGg8La8LciSg8LE86bbarc93fa8Ka8Lfg8KRbbahciGghahciSghE86bbarc94fa8Kahfg8KRbbaiRbdghco4g8La8LciSg8LE86bbarc95fa8Ka8Lfg8KRbbahcl4ciGg8La8LciSg8LE86bbarc96fa8Ka8Lfg8KRbbahcd4ciGg8La8LciSg8LE86bbarc97fa8Ka8Lfg8KRbbahciGghahciSghE86bbarc98fa8KahfghRbbaiRbigico4g8Ka8KciSg8KE86bbarc99faha8KfghRbbaicl4ciGg8Ka8KciSg8KE86bbarc9:faha8KfghRbbaicd4ciGg8Ka8KciSg8KE86bbarcufaha8KfgrRbbaiciGgiaiciSgiE86bbaraifhixdkaraiRbwaiRbbghcl4g8Ka8KcsSg8KE86bbaqaofgrcGfaicwfa8Kfg8KRbbahcsGghahcsSghE86bbarcVfa8KahfghRbbaiRbeg8Kcl4g8La8LcsSg8LE86bbarc7faha8LfghRbba8KcsGg8Ka8KcsSg8KE86bbarctfaha8KfghRbbaiRbdg8Kcl4g8La8LcsSg8LE86bbarc91faha8LfghRbba8KcsGg8Ka8KcsSg8KE86bbarc4faha8KfghRbbaiRbig8Kcl4g8La8LcsSg8LE86bbarc93faha8LfghRbba8KcsGg8Ka8KcsSg8KE86bbarc94faha8KfghRbbaiRblg8Kcl4g8La8LcsSg8LE86bbarc95faha8LfghRbba8KcsGg8Ka8KcsSg8KE86bbarc96faha8KfghRbbaiRbvg8Kcl4g8La8LcsSg8LE86bbarc97faha8LfghRbba8KcsGg8Ka8KcsSg8KE86bbarc98faha8KfghRbbaiRbog8Kcl4g8La8LcsSg8LE86bbarc99faha8LfghRbba8KcsGg8Ka8KcsSg8KE86bbarc9:faha8KfghRbbaiRbrgicl4g8Ka8KcsSg8KE86bbarcufaha8KfgrRbbaicsGgiaicsSgiE86bbaraifhixekarai8Pbw83bwarai8Pbb83bbaiczfhikdnaoaC9pmbalcdfhlaoczfhraPai9RcL0mekkaoaC6moaimexokaCmva8FTmvkaqaAfhqa8Ecefg8Ecl9hmbkdndndndnawTmbasa8Acd4fRbbgociGPlbedrbkaATmdaza8Afh8Fazcj;cbfhhcbh8EaEhaina8FRbbhraahocbhlinaoahalfRbbgqce4cbaqceG9R7arfgr86bbaoadfhoaAalcefgl9hmbkaacefhaa8Fcefh8FahaAfhha8Ecefg8Ecl9hmbxikkaATmeaza8Afhaazcj;cbfhhcbhoceh8EaYh8FinaEaofhlaa8Vbbhrcbhoinala8FaofRbbcwtahaofRbbgqVc;:FiGce4cbaqceG9R7arfgr87bbaladfhlaLaocefgofmbka8FaQfh8FcdhoaacdfhaahaQfhha8EceGhlcbh8EalmbxdkkaATmbaocl4h8Eaza8AfRbbhqcwhoa3hlinalRbbaotaqVhqalcefhlaocwfgoca9hmbkcbhhaEh8FaYhainazcj;cbfahfRbbhrcwhoaahlinalRbbaotarVhralaAfhlaocwfgoca9hmbkara8E94aq7hqcbhoa8Fhlinalaqao486bbalcefhlaocwfgoca9hmbka8Fadfh8FaacefhaahcefghaA9hmbkkaEclfhEa3clfh3a8Aclfg8Aad6mbkaXazcjdfaAad2z:jjjjb8AazazcjdfaAcufad2fadz:jjjjb8AaAaOfhOaihxaimbkc9:hoxdkcbc99aPax9RakSEhoxekc9:hokavcj;kbf8Kjjjjbaok:ysezu8Jjjjjbc;ae9Rgv8Kjjjjbc9:hodnalaeci9UgrcHf6mbcuhoaiRbbgwc;WeGc;Ge9hmbawcsGgDce0mbavc;abfcFecjez:kjjjb8Aav9cu83iUav9cu83i8Wav9cu83iyav9cu83iaav9cu83iKav9cu83izav9cu83iwav9cu83ibaialfc9WfhqaicefgwarfhldnaeTmbcmcsaDceSEhkcbhxcbhmcbhrcbhicbhoindnalaq9nmbc9:hoxikdndnawRbbgDc;Ve0mbavc;abfaoaDcu7gPcl4fcsGcitfgsydlhzasydbhHdndnaDcsGgsak9pmbavaiaPfcsGcdtfydbaxasEhDaxasTgOfhxxekdndnascsSmbcehOasc987asamffcefhDxekalcefhDal8SbbgscFeGhPdndnascu9mmbaDhlxekalcvfhlaPcFbGhPcrhsdninaD8SbbgOcFbGastaPVhPaOcu9kmeaDcefhDascrfgsc8J9hmbxdkkaDcefhlkcehOaPce4cbaPceG9R7amfhDkaDhmkavc;abfaocitfgsaDBdbasazBdlavaicdtfaDBdbavc;abfaocefcsGcitfgsaHBdbasaDBdlaocdfhoaOaifhidnadcd9hmbabarcetfgsaH87ebasclfaD87ebascdfaz87ebxdkabarcdtfgsaHBdbascwfaDBdbasclfazBdbxekdnaDcpe0mbavaiaqaDcsGfRbbgscl4gP9RcsGcdtfydbaxcefgOaPEhDavaias9RcsGcdtfydbaOaPTgzfgOascsGgPEhsaPThPdndnadcd9hmbabarcetfgHax87ebaHclfas87ebaHcdfaD87ebxekabarcdtfgHaxBdbaHcwfasBdbaHclfaDBdbkavaicdtfaxBdbavc;abfaocitfgHaDBdbaHaxBdlavaicefgicsGcdtfaDBdbavc;abfaocefcsGcitfgHasBdbaHaDBdlavaiazfgicsGcdtfasBdbavc;abfaocdfcsGcitfgDaxBdbaDasBdlaocifhoaiaPfhiaOaPfhxxekaxcbalRbbgsEgHaDc;:eSgDfhOascsGhAdndnascl4gCmbaOcefhzxekaOhzavaiaC9RcsGcdtfydbhOkdndnaAmbazcefhxxekazhxavaias9RcsGcdtfydbhzkdndnaDTmbalcefhDxekalcdfhDal8SbegPcFeGhsdnaPcu9kmbalcofhHascFbGhscrhldninaD8SbbgPcFbGaltasVhsaPcu9kmeaDcefhDalcrfglc8J9hmbkaHhDxekaDcefhDkasce4cbasceG9R7amfgmhHkdndnaCcsSmbaDhsxekaDcefhsaD8SbbglcFeGhPdnalcu9kmbaDcvfhOaPcFbGhPcrhldninas8SbbgDcFbGaltaPVhPaDcu9kmeascefhsalcrfglc8J9hmbkaOhsxekascefhskaPce4cbaPceG9R7amfgmhOkdndnaAcsSmbashlxekascefhlas8SbbgDcFeGhPdnaDcu9kmbascvfhzaPcFbGhPcrhDdninal8SbbgscFbGaDtaPVhPascu9kmealcefhlaDcrfgDc8J9hmbkazhlxekalcefhlkaPce4cbaPceG9R7amfgmhzkdndnadcd9hmbabarcetfgDaH87ebaDclfaz87ebaDcdfaO87ebxekabarcdtfgDaHBdbaDcwfazBdbaDclfaOBdbkavc;abfaocitfgDaOBdbaDaHBdlavaicdtfaHBdbavc;abfaocefcsGcitfgDazBdbaDaOBdlavaicefgicsGcdtfaOBdbavc;abfaocdfcsGcitfgDaHBdbaDazBdlavaiaCTaCcsSVfgicsGcdtfazBdbaiaATaAcsSVfhiaocifhokawcefhwaocsGhoaicsGhiarcifgrae6mbkkcbc99alaqSEhokavc;aef8Kjjjjbaok:clevu8Jjjjjbcz9Rhvdnalaecvf9pmbc9:skdnaiRbbc;:eGc;qeSmbcuskav9cb83iwaicefhoaialfc98fhrdnaeTmbdnadcdSmbcbhwindnaoar6mbc9:skaocefhlao8SbbgicFeGhddndnaicu9mmbalhoxekaocvfhoadcFbGhdcrhidninal8SbbgDcFbGaitadVhdaDcu9kmealcefhlaicrfgic8J9hmbxdkkalcefhokabawcdtfadc8Etc8F91adcd47avcwfadceGcdtVglydbfgiBdbalaiBdbawcefgwae9hmbxdkkcbhwindnaoar6mbc9:skaocefhlao8SbbgicFeGhddndnaicu9mmbalhoxekaocvfhoadcFbGhdcrhidninal8SbbgDcFbGaitadVhdaDcu9kmealcefhlaicrfgic8J9hmbxdkkalcefhokabawcetfadc8Etc8F91adcd47avcwfadceGcdtVglydbfgi87ebalaiBdbawcefgwae9hmbkkcbc99aoarSEk:Lvoeue99dud99eud99dndnadcl9hmbaeTmeindndnabcdfgd8Sbb:Yab8Sbbgi:Ygl:l:tabcefgv8Sbbgo:Ygr:l:tgwJbb;:9cawawNJbbbbawawJbbbb9GgDEgq:mgkaqaicb9iEalMgwawNakaqaocb9iEarMgqaqNMM:r:vglNJbbbZJbbb:;aDEMgr:lJbbb9p9DTmbar:Ohixekcjjjj94hikadai86bbdndnaqalNJbbbZJbbb:;aqJbbbb9GEMgq:lJbbb9p9DTmbaq:Ohdxekcjjjj94hdkavad86bbdndnawalNJbbbZJbbb:;awJbbbb9GEMgw:lJbbb9p9DTmbaw:Ohdxekcjjjj94hdkabad86bbabclfhbaecufgembxdkkaeTmbindndnabclfgd8Ueb:Yab8Uebgi:Ygl:l:tabcdfgv8Uebgo:Ygr:l:tgwJb;:FSawawNJbbbbawawJbbbb9GgDEgq:mgkaqaicb9iEalMgwawNakaqaocb9iEarMgqaqNMM:r:vglNJbbbZJbbb:;aDEMgr:lJbbb9p9DTmbar:Ohixekcjjjj94hikadai87ebdndnaqalNJbbbZJbbb:;aqJbbbb9GEMgq:lJbbb9p9DTmbaq:Ohdxekcjjjj94hdkavad87ebdndnawalNJbbbZJbbb:;awJbbbb9GEMgw:lJbbb9p9DTmbaw:Ohdxekcjjjj94hdkabad87ebabcwfhbaecufgembkkk:4ioiue99dud99dud99dnaeTmbcbhiabhlindndnal8Uebgv:YgoJ:ji:1Salcof8UebgrciVgw:Y:vgDNJbbbZJbbb:;avcu9kEMgq:lJbbb9p9DTmbaq:Ohkxekcjjjj94hkkalclf8Uebhvalcdf8UebhxalarcefciGcetfak87ebdndnax:YgqaDNJbbbZJbbb:;axcu9kEMgm:lJbbb9p9DTmbam:Ohxxekcjjjj94hxkabaiarciGgkfcd7cetfax87ebdndnav:YgmaDNJbbbZJbbb:;avcu9kEMgP:lJbbb9p9DTmbaP:Ohvxekcjjjj94hvkalarcufciGcetfav87ebdndnawaw2:ZgPaPMaoaoN:taqaqN:tamamN:tgoJbbbbaoJbbbb9GE:raDNJbbbZMgD:lJbbb9p9DTmbaD:Ohrxekcjjjj94hrkalakcetfar87ebalcwfhlaiclfhiaecufgembkkk9mbdnadcd4ae2gdTmbinababydbgecwtcw91:Yaece91cjjj98Gcjjj;8if::NUdbabclfhbadcufgdmbkkk:Tvirud99eudndnadcl9hmbaeTmeindndnabRbbgiabcefgl8Sbbgvabcdfgo8Sbbgrf9R:YJbbuJabcifgwRbbgdce4adVgDcd4aDVgDcl4aDVgD:Z:vgqNJbbbZMgk:lJbbb9p9DTmbak:Ohxxekcjjjj94hxkaoax86bbdndnaraif:YaqNJbbbZMgk:lJbbb9p9DTmbak:Ohoxekcjjjj94hokalao86bbdndnavaifar9R:YaqNJbbbZMgk:lJbbb9p9DTmbak:Ohixekcjjjj94hikabai86bbdndnaDadcetGadceGV:ZaqNJbbbZMgq:lJbbb9p9DTmbaq:Ohdxekcjjjj94hdkawad86bbabclfhbaecufgembxdkkaeTmbindndnab8Vebgiabcdfgl8Uebgvabclfgo8Uebgrf9R:YJbFu9habcofgw8Vebgdce4adVgDcd4aDVgDcl4aDVgDcw4aDVgD:Z:vgqNJbbbZMgk:lJbbb9p9DTmbak:Ohxxekcjjjj94hxkaoax87ebdndnaraif:YaqNJbbbZMgk:lJbbb9p9DTmbak:Ohoxekcjjjj94hokalao87ebdndnavaifar9R:YaqNJbbbZMgk:lJbbb9p9DTmbak:Ohixekcjjjj94hikabai87ebdndnaDadcetGadceGV:ZaqNJbbbZMgq:lJbbb9p9DTmbaq:Ohdxekcjjjj94hdkawad87ebabcwfhbaecufgembkkk9teiucbcbyd:K:G:cjbgeabcifc98GfgbBd:K:G:cjbdndnabZbcztgd9nmbcuhiabad9RcFFifcz4nbcuSmekaehikaik;LeeeudndnaeabVciGTmbabhixekdndnadcz9pmbabhixekabhiinaiaeydbBdbaiclfaeclfydbBdbaicwfaecwfydbBdbaicxfaecxfydbBdbaeczfheaiczfhiadc9Wfgdcs0mbkkadcl6mbinaiaeydbBdbaeclfheaiclfhiadc98fgdci0mbkkdnadTmbinaiaeRbb86bbaicefhiaecefheadcufgdmbkkabk;aeedudndnabciGTmbabhixekaecFeGc:b:c:ew2hldndnadcz9pmbabhixekabhiinaialBdbaicxfalBdbaicwfalBdbaiclfalBdbaiczfhiadc9Wfgdcs0mbkkadcl6mbinaialBdbaiclfhiadc98fgdci0mbkkdnadTmbinaiae86bbaicefhiadcufgdmbkkabkk83dbcj:Gdk8Kbbbbdbbblbbbwbbbbbbbebbbdbbblbbbwbbbbc:K:Gdkl8W:qbb`,t=`b9H79TebbbeKl9Gbb9Gvuuuuueu9Giuuub9Geueuixkbbebeeddddilve9Weeeviebeoweuecj:Gdkr;Neqo9TW9T9VV95dbH9F9F939H79T9F9J9H229F9Jt9VV7bb8A9TW79O9V9Wt9F9KW9J9V9KW9wWVtW949c919M9MWVbdY9TW79O9V9Wt9F9KW9J9V9KW69U9KW949c919M9MWVblE9TW79O9V9Wt9F9KW9J9V9KW69U9KW949tWG91W9U9JWbvL9TW79O9V9Wt9F9KW9J9V9KWS9P2tWV9p9JtboK9TW79O9V9Wt9F9KW9J9V9KWS9P2tWV9r919HtbrL9TW79O9V9Wt9F9KW9J9V9KWS9P2tWVT949WbwY9TW79O9V9Wt9F9KW9J9V9KWS9P2tWVJ9V29VVbDl79IV9Rbqq:W9Dklbzik94evu8Jjjjjbcz9Rhbcbheincbhdcbhiinabcwfadfaicjuaead4ceGglE86bbaialfhiadcefgdcw9hmbkaeai86b:q:W:cjbaecitab8Piw83i:q:G:cjbaecefgecjd9hmbkk:JBl8Aud97dur978Jjjjjbcj;kb9Rgv8Kjjjjbc9:hodnalTmbcuhoaiRbbgrc;WeGc:Ge9hmbarcsGgwce0mbc9:hoalcufadcd4cbawEgDadfgrcKcaawEgqaraq0Egk6mbaialfgxar9RhodnadTgmmbavaoad;8qbbkaicefhPcj;abad9Uc;WFbGcjdadca0EhsdndndnadTmbaoadfhzcbhHinaeaH9nmdaxaP9RaD6miabaHad2fhOaPaDfhAasaeaH9RaHasfae6EgCcsfgocl4cifcd4hXavcj;cbfaoc9WGgQcetfhLavcj;cbfaQci2fhKavcj;cbfaQfhYcbh8Aaoc;ab6hEincbh3dnawTmbaPa8Acd4fRbbh3kcbh5avcj;cbfh8Eindndndndna3a5cet4ciGgoc9:fPdebdkaxaA9RaQ6mwdnaQTmbavcj;cbfa5aQ2faAaQ;8qbbkaAaCfhAxdkaQTmeavcj;cbfa5aQ2fcbaQ;8kbxekaxaA9RaX6moaoclVcbawEhraAaXfhocbhidnaEmbaxao9Rc;Gb6mbcbhlina8EalfhidndndndndndnaAalco4fRbbgqciGarfPDbedibledibkaipxbbbbbbbbbbbbbbbbpklbxlkaiaopbblaopbbbg8Fclp:mea8FpmbzeHdOiAlCvXoQrLg8Fcdp:mea8FpmbzeHdOiAlCvXoQrLpxiiiiiiiiiiiiiiiip9ogapxiiiiiiiiiiiiiiiip8Jg8Fp5b9cjF;8;4;W;G;ab9:9cU1:Nghcitpbi:q:G:cjbahRb:q:W:cjbghpsa8Fp5e9cjF;8;4;W;G;ab9:9cU1:Nggcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPaaa8Fp9spklbahaoclffagRb:q:W:cjbfhoxikaiaopbbwaopbbbg8Fclp:mea8FpmbzeHdOiAlCvXoQrLpxssssssssssssssssp9ogapxssssssssssssssssp8Jg8Fp5b9cjF;8;4;W;G;ab9:9cU1:Nghcitpbi:q:G:cjbahRb:q:W:cjbghpsa8Fp5e9cjF;8;4;W;G;ab9:9cU1:Nggcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPaaa8Fp9spklbahaocwffagRb:q:W:cjbfhoxdkaiaopbbbpklbaoczfhoxekaiaopbbdaoRbbghcitpbi:q:G:cjbahRb:q:W:cjbghpsaoRbeggcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPpklbahaocdffagRb:q:W:cjbfhokdndndndndndnaqcd4ciGarfPDbedibledibkaiczfpxbbbbbbbbbbbbbbbbpklbxlkaiczfaopbblaopbbbg8Fclp:mea8FpmbzeHdOiAlCvXoQrLg8Fcdp:mea8FpmbzeHdOiAlCvXoQrLpxiiiiiiiiiiiiiiiip9ogapxiiiiiiiiiiiiiiiip8Jg8Fp5b9cjF;8;4;W;G;ab9:9cU1:Nghcitpbi:q:G:cjbahRb:q:W:cjbghpsa8Fp5e9cjF;8;4;W;G;ab9:9cU1:Nggcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPaaa8Fp9spklbahaoclffagRb:q:W:cjbfhoxikaiczfaopbbwaopbbbg8Fclp:mea8FpmbzeHdOiAlCvXoQrLpxssssssssssssssssp9ogapxssssssssssssssssp8Jg8Fp5b9cjF;8;4;W;G;ab9:9cU1:Nghcitpbi:q:G:cjbahRb:q:W:cjbghpsa8Fp5e9cjF;8;4;W;G;ab9:9cU1:Nggcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPaaa8Fp9spklbahaocwffagRb:q:W:cjbfhoxdkaiczfaopbbbpklbaoczfhoxekaiczfaopbbdaoRbbghcitpbi:q:G:cjbahRb:q:W:cjbghpsaoRbeggcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPpklbahaocdffagRb:q:W:cjbfhokdndndndndndnaqcl4ciGarfPDbedibledibkaicafpxbbbbbbbbbbbbbbbbpklbxlkaicafaopbblaopbbbg8Fclp:mea8FpmbzeHdOiAlCvXoQrLg8Fcdp:mea8FpmbzeHdOiAlCvXoQrLpxiiiiiiiiiiiiiiiip9ogapxiiiiiiiiiiiiiiiip8Jg8Fp5b9cjF;8;4;W;G;ab9:9cU1:Nghcitpbi:q:G:cjbahRb:q:W:cjbghpsa8Fp5e9cjF;8;4;W;G;ab9:9cU1:Nggcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPaaa8Fp9spklbahaoclffagRb:q:W:cjbfhoxikaicafaopbbwaopbbbg8Fclp:mea8FpmbzeHdOiAlCvXoQrLpxssssssssssssssssp9ogapxssssssssssssssssp8Jg8Fp5b9cjF;8;4;W;G;ab9:9cU1:Nghcitpbi:q:G:cjbahRb:q:W:cjbghpsa8Fp5e9cjF;8;4;W;G;ab9:9cU1:Nggcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPaaa8Fp9spklbahaocwffagRb:q:W:cjbfhoxdkaicafaopbbbpklbaoczfhoxekaicafaopbbdaoRbbghcitpbi:q:G:cjbahRb:q:W:cjbghpsaoRbeggcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPpklbahaocdffagRb:q:W:cjbfhokdndndndndndnaqco4arfPDbedibledibkaic8Wfpxbbbbbbbbbbbbbbbbpklbxlkaic8Wfaopbblaopbbbg8Fclp:mea8FpmbzeHdOiAlCvXoQrLg8Fcdp:mea8FpmbzeHdOiAlCvXoQrLpxiiiiiiiiiiiiiiiip9ogapxiiiiiiiiiiiiiiiip8Jg8Fp5b9cjF;8;4;W;G;ab9:9cU1:Ngicitpbi:q:G:cjbaiRb:q:W:cjbgipsa8Fp5e9cjF;8;4;W;G;ab9:9cU1:Ngqcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPaaa8Fp9spklbaiaoclffaqRb:q:W:cjbfhoxikaic8Wfaopbbwaopbbbg8Fclp:mea8FpmbzeHdOiAlCvXoQrLpxssssssssssssssssp9ogapxssssssssssssssssp8Jg8Fp5b9cjF;8;4;W;G;ab9:9cU1:Ngicitpbi:q:G:cjbaiRb:q:W:cjbgipsa8Fp5e9cjF;8;4;W;G;ab9:9cU1:Ngqcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPaaa8Fp9spklbaiaocwffaqRb:q:W:cjbfhoxdkaic8Wfaopbbbpklbaoczfhoxekaic8WfaopbbdaoRbbgicitpbi:q:G:cjbaiRb:q:W:cjbgipsaoRbegqcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPpklbaiaocdffaqRb:q:W:cjbfhokalc;abfhialcjefaQ0meaihlaxao9Rc;Fb0mbkkdnaiaQ9pmbaici4hlinaxao9RcK6mwa8EaifhqdndndndndndnaAaico4fRbbalcoG4ciGarfPDbedibledibkaqpxbbbbbbbbbbbbbbbbpkbbxlkaqaopbblaopbbbg8Fclp:mea8FpmbzeHdOiAlCvXoQrLg8Fcdp:mea8FpmbzeHdOiAlCvXoQrLpxiiiiiiiiiiiiiiiip9ogapxiiiiiiiiiiiiiiiip8Jg8Fp5b9cjF;8;4;W;G;ab9:9cU1:Nghcitpbi:q:G:cjbahRb:q:W:cjbghpsa8Fp5e9cjF;8;4;W;G;ab9:9cU1:Nggcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPaaa8Fp9spkbbahaoclffagRb:q:W:cjbfhoxikaqaopbbwaopbbbg8Fclp:mea8FpmbzeHdOiAlCvXoQrLpxssssssssssssssssp9ogapxssssssssssssssssp8Jg8Fp5b9cjF;8;4;W;G;ab9:9cU1:Nghcitpbi:q:G:cjbahRb:q:W:cjbghpsa8Fp5e9cjF;8;4;W;G;ab9:9cU1:Nggcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPaaa8Fp9spkbbahaocwffagRb:q:W:cjbfhoxdkaqaopbbbpkbbaoczfhoxekaqaopbbdaoRbbghcitpbi:q:G:cjbahRb:q:W:cjbghpsaoRbeggcitpbi:q:G:cjbp9UpmbedilvorzHOACXQLpPpkbbahaocdffagRb:q:W:cjbfhokalcdfhlaiczfgiaQ6mbkkaohAaoTmoka8EaQfh8Ea5cefg5cl9hmbkdndndndnawTmbaza8Acd4fRbbglciGPlbedwbkaQTmdavcjdfa8Afhlava8Afpbdbh8Jcbhoinalavcj;cbfaofpblbg8KaYaofpblbg8LpmbzeHdOiAlCvXoQrLg8MaLaofpblbg8NaKaofpblbgypmbzeHdOiAlCvXoQrLg8PpmbezHdiOAlvCXorQLg8Fcep9Ta8Fpxeeeeeeeeeeeeeeeegap9op9Hp9rg8Fa8Jp9Ug8Jp9Abbbaladfgla8Ja8Fa8Fpmlvorlvorlvorlvorp9Ug8Jp9Abbbaladfgla8Ja8Fa8FpmwDqkwDqkwDqkwDqkp9Ug8Jp9Abbbaladfgla8Ja8Fa8FpmxmPsxmPsxmPsxmPsp9Ug8Jp9Abbbaladfgla8Ja8Ma8PpmwDKYqk8AExm35Ps8E8Fg8Fcep9Ta8Faap9op9Hp9rg8Fp9Ug8Jp9Abbbaladfgla8Ja8Fa8Fpmlvorlvorlvorlvorp9Ug8Jp9Abbbaladfgla8Ja8Fa8FpmwDqkwDqkwDqkwDqkp9Ug8Jp9Abbbaladfgla8Ja8Fa8FpmxmPsxmPsxmPsxmPsp9Ug8Jp9Abbbaladfgla8Ja8Ka8LpmwKDYq8AkEx3m5P8Es8Fg8Ka8NaypmwKDYq8AkEx3m5P8Es8Fg8LpmbezHdiOAlvCXorQLg8Fcep9Ta8Faap9op9Hp9rg8Fp9Ug8Jp9Abbbaladfgla8Ja8Fa8Fpmlvorlvorlvorlvorp9Ug8Jp9Abbbaladfgla8Ja8Fa8FpmwDqkwDqkwDqkwDqkp9Ug8Jp9Abbbaladfgla8Ja8Fa8FpmxmPsxmPsxmPsxmPsp9Ug8Jp9Abbbaladfgla8Ja8Ka8LpmwDKYqk8AExm35Ps8E8Fg8Fcep9Ta8Faap9op9Hp9rg8Fp9Ugap9Abbbaladfglaaa8Fa8Fpmlvorlvorlvorlvorp9Ugap9Abbbaladfglaaa8Fa8FpmwDqkwDqkwDqkwDqkp9Ugap9Abbbaladfglaaa8Fa8FpmxmPsxmPsxmPsxmPsp9Ug8Jp9AbbbaladfhlaoczfgoaQ6mbxikkaQTmeavcjdfa8Afhlava8Afpbdbh8Jcbhoinalavcj;cbfaofpblbg8KaYaofpblbg8LpmbzeHdOiAlCvXoQrLg8MaLaofpblbg8NaKaofpblbgypmbzeHdOiAlCvXoQrLg8PpmbezHdiOAlvCXorQLg8Fcep:nea8Fpxebebebebebebebebgap9op:bep9rg8Fa8Jp:oeg8Jp9Abbbaladfgla8Ja8Fa8Fpmlvorlvorlvorlvorp:oeg8Jp9Abbbaladfgla8Ja8Fa8FpmwDqkwDqkwDqkwDqkp:oeg8Jp9Abbbaladfgla8Ja8Fa8FpmxmPsxmPsxmPsxmPsp:oeg8Jp9Abbbaladfgla8Ja8Ma8PpmwDKYqk8AExm35Ps8E8Fg8Fcep:nea8Faap9op:bep9rg8Fp:oeg8Jp9Abbbaladfgla8Ja8Fa8Fpmlvorlvorlvorlvorp:oeg8Jp9Abbbaladfgla8Ja8Fa8FpmwDqkwDqkwDqkwDqkp:oeg8Jp9Abbbaladfgla8Ja8Fa8FpmxmPsxmPsxmPsxmPsp:oeg8Jp9Abbbaladfgla8Ja8Ka8LpmwKDYq8AkEx3m5P8Es8Fg8Ka8NaypmwKDYq8AkEx3m5P8Es8Fg8LpmbezHdiOAlvCXorQLg8Fcep:nea8Faap9op:bep9rg8Fp:oeg8Jp9Abbbaladfgla8Ja8Fa8Fpmlvorlvorlvorlvorp:oeg8Jp9Abbbaladfgla8Ja8Fa8FpmwDqkwDqkwDqkwDqkp:oeg8Jp9Abbbaladfgla8Ja8Fa8FpmxmPsxmPsxmPsxmPsp:oeg8Jp9Abbbaladfgla8Ja8Ka8LpmwDKYqk8AExm35Ps8E8Fg8Fcep:nea8Faap9op:bep9rg8Fp:oegap9Abbbaladfglaaa8Fa8Fpmlvorlvorlvorlvorp:oegap9Abbbaladfglaaa8Fa8FpmwDqkwDqkwDqkwDqkp:oegap9Abbbaladfglaaa8Fa8FpmxmPsxmPsxmPsxmPsp:oeg8Jp9AbbbaladfhlaoczfgoaQ6mbxdkkaQTmbcbhocbalcl4gl9Rc8FGhiavcjdfa8Afhrava8Afpbdbhainaravcj;cbfaofpblbg8JaYaofpblbg8KpmbzeHdOiAlCvXoQrLg8LaLaofpblbg8MaKaofpblbg8NpmbzeHdOiAlCvXoQrLgypmbezHdiOAlvCXorQLg8Faip:Rea8Falp:Tep9qg8Faap9rgap9Abbbaradfgraaa8Fa8Fpmlvorlvorlvorlvorp9rgap9Abbbaradfgraaa8Fa8FpmwDqkwDqkwDqkwDqkp9rgap9Abbbaradfgraaa8Fa8FpmxmPsxmPsxmPsxmPsp9rgap9Abbbaradfgraaa8LaypmwDKYqk8AExm35Ps8E8Fg8Faip:Rea8Falp:Tep9qg8Fp9rgap9Abbbaradfgraaa8Fa8Fpmlvorlvorlvorlvorp9rgap9Abbbaradfgraaa8Fa8FpmwDqkwDqkwDqkwDqkp9rgap9Abbbaradfgraaa8Fa8FpmxmPsxmPsxmPsxmPsp9rgap9Abbbaradfgraaa8Ja8KpmwKDYq8AkEx3m5P8Es8Fg8Ja8Ma8NpmwKDYq8AkEx3m5P8Es8Fg8KpmbezHdiOAlvCXorQLg8Faip:Rea8Falp:Tep9qg8Fp9rgap9Abbbaradfgraaa8Fa8Fpmlvorlvorlvorlvorp9rgap9Abbbaradfgraaa8Fa8FpmwDqkwDqkwDqkwDqkp9rgap9Abbbaradfgraaa8Fa8FpmxmPsxmPsxmPsxmPsp9rgap9Abbbaradfgraaa8Ja8KpmwDKYqk8AExm35Ps8E8Fg8Faip:Rea8Falp:Tep9qg8Fp9rgap9Abbbaradfgraaa8Fa8Fpmlvorlvorlvorlvorp9rgap9Abbbaradfgraaa8Fa8FpmwDqkwDqkwDqkwDqkp9rgap9Abbbaradfgraaa8Fa8FpmxmPsxmPsxmPsxmPsp9rgap9AbbbaradfhraoczfgoaQ6mbkka8Aclfg8Aad6mbkdnaCad2goTmbaOavcjdfao;8qbbkdnammbavavcjdfaCcufad2fad;8qbbkaCaHfhHc9:hoaAhPaAmbxlkkaeTmbaDalfhrcbhocuhlinaralaD9RglfaD6mdasaeao9Raoasfae6Eaofgoae6mbkaial9RhPkcbc99axaP9RakSEhoxekc9:hokavcj;kbf8Kjjjjbaokwbz:bjjjbkNsezu8Jjjjjbc;ae9Rgv8Kjjjjbc9:hodnalaeci9UgrcHf6mbcuhoaiRbbgwc;WeGc;Ge9hmbawcsGgDce0mbavc;abfcFecje;8kbav9cu83iUav9cu83i8Wav9cu83iyav9cu83iaav9cu83iKav9cu83izav9cu83iwav9cu83ibaialfc9WfhqaicefgwarfhldnaeTmbcmcsaDceSEhkcbhxcbhmcbhrcbhicbhoindnalaq9nmbc9:hoxikdndnawRbbgDc;Ve0mbavc;abfaoaDcu7gPcl4fcsGcitfgsydlhzasydbhHdndnaDcsGgsak9pmbavaiaPfcsGcdtfydbaxasEhDaxasTgOfhxxekdndnascsSmbcehOasc987asamffcefhDxekalcefhDal8SbbgscFeGhPdndnascu9mmbaDhlxekalcvfhlaPcFbGhPcrhsdninaD8SbbgOcFbGastaPVhPaOcu9kmeaDcefhDascrfgsc8J9hmbxdkkaDcefhlkcehOaPce4cbaPceG9R7amfhDkaDhmkavc;abfaocitfgsaDBdbasazBdlavaicdtfaDBdbavc;abfaocefcsGcitfgsaHBdbasaDBdlaocdfhoaOaifhidnadcd9hmbabarcetfgsaH87ebasclfaD87ebascdfaz87ebxdkabarcdtfgsaHBdbascwfaDBdbasclfazBdbxekdnaDcpe0mbavaiaqaDcsGfRbbgscl4gP9RcsGcdtfydbaxcefgOaPEhDavaias9RcsGcdtfydbaOaPTgzfgOascsGgPEhsaPThPdndnadcd9hmbabarcetfgHax87ebaHclfas87ebaHcdfaD87ebxekabarcdtfgHaxBdbaHcwfasBdbaHclfaDBdbkavaicdtfaxBdbavc;abfaocitfgHaDBdbaHaxBdlavaicefgicsGcdtfaDBdbavc;abfaocefcsGcitfgHasBdbaHaDBdlavaiazfgicsGcdtfasBdbavc;abfaocdfcsGcitfgDaxBdbaDasBdlaocifhoaiaPfhiaOaPfhxxekaxcbalRbbgsEgHaDc;:eSgDfhOascsGhAdndnascl4gCmbaOcefhzxekaOhzavaiaC9RcsGcdtfydbhOkdndnaAmbazcefhxxekazhxavaias9RcsGcdtfydbhzkdndnaDTmbalcefhDxekalcdfhDal8SbegPcFeGhsdnaPcu9kmbalcofhHascFbGhscrhldninaD8SbbgPcFbGaltasVhsaPcu9kmeaDcefhDalcrfglc8J9hmbkaHhDxekaDcefhDkasce4cbasceG9R7amfgmhHkdndnaCcsSmbaDhsxekaDcefhsaD8SbbglcFeGhPdnalcu9kmbaDcvfhOaPcFbGhPcrhldninas8SbbgDcFbGaltaPVhPaDcu9kmeascefhsalcrfglc8J9hmbkaOhsxekascefhskaPce4cbaPceG9R7amfgmhOkdndnaAcsSmbashlxekascefhlas8SbbgDcFeGhPdnaDcu9kmbascvfhzaPcFbGhPcrhDdninal8SbbgscFbGaDtaPVhPascu9kmealcefhlaDcrfgDc8J9hmbkazhlxekalcefhlkaPce4cbaPceG9R7amfgmhzkdndnadcd9hmbabarcetfgDaH87ebaDclfaz87ebaDcdfaO87ebxekabarcdtfgDaHBdbaDcwfazBdbaDclfaOBdbkavc;abfaocitfgDaOBdbaDaHBdlavaicdtfaHBdbavc;abfaocefcsGcitfgDazBdbaDaOBdlavaicefgicsGcdtfaOBdbavc;abfaocdfcsGcitfgDaHBdbaDazBdlavaiaCTaCcsSVfgicsGcdtfazBdbaiaATaAcsSVfhiaocifhokawcefhwaocsGhoaicsGhiarcifgrae6mbkkcbc99alaqSEhokavc;aef8Kjjjjbaok:clevu8Jjjjjbcz9Rhvdnalaecvf9pmbc9:skdnaiRbbc;:eGc;qeSmbcuskav9cb83iwaicefhoaialfc98fhrdnaeTmbdnadcdSmbcbhwindnaoar6mbc9:skaocefhlao8SbbgicFeGhddndnaicu9mmbalhoxekaocvfhoadcFbGhdcrhidninal8SbbgDcFbGaitadVhdaDcu9kmealcefhlaicrfgic8J9hmbxdkkalcefhokabawcdtfadc8Etc8F91adcd47avcwfadceGcdtVglydbfgiBdbalaiBdbawcefgwae9hmbxdkkcbhwindnaoar6mbc9:skaocefhlao8SbbgicFeGhddndnaicu9mmbalhoxekaocvfhoadcFbGhdcrhidninal8SbbgDcFbGaitadVhdaDcu9kmealcefhlaicrfgic8J9hmbxdkkalcefhokabawcetfadc8Etc8F91adcd47avcwfadceGcdtVglydbfgi87ebalaiBdbawcefgwae9hmbkkcbc99aoarSEk;Toio97eue97aec98Ghedndnadcl9hmbaeTmecbhdinababpbbbgicKp:RecKp:Sep;6eglaicwp:RecKp:Sep;6ealp;Geaiczp:RecKp:Sep;6egvp;Gep;Kep;Legopxbbbbbbbbbbbbbbbbp:2egralpxbbbjbbbjbbbjbbbjgwp9op9rp;Keglpxbb;:9cbb;:9cbb;:9cbb;:9calalp;Meaoaop;Meavaravawp9op9rp;Keglalp;Mep;Kep;Kep;Jep;Negvp;Mepxbbn0bbn0bbn0bbn0grp;KepxFbbbFbbbFbbbFbbbp9oaipxbbbFbbbFbbbFbbbFp9op9qalavp;Mearp;Kecwp:RepxbFbbbFbbbFbbbFbbp9op9qaoavp;Mearp;Keczp:RepxbbFbbbFbbbFbbbFbp9op9qpkbbabczfhbadclfgdae6mbxdkkaeTmbcbhdinabczfgDaDpbbbgipxbbbbbbFFbbbbbbFFgwp9oabpbbbgoaipmbediwDqkzHOAKY8AEgvczp:Reczp:Sep;6eglaoaipmlvorxmPsCXQL358E8FpxFubbFubbFubbFubbp9op;6eavczp:Sep;6egvp;Gealp;Gep;Kep;Legipxbbbbbbbbbbbbbbbbp:2egralpxbbbjbbbjbbbjbbbjgqp9op9rp;Keglpxb;:FSb;:FSb;:FSb;:FSalalp;Meaiaip;Meavaravaqp9op9rp;Keglalp;Mep;Kep;Kep;Jep;Negvp;Mepxbbn0bbn0bbn0bbn0grp;KepxFFbbFFbbFFbbFFbbp9oaiavp;Mearp;Keczp:Rep9qgialavp;Mearp;KepxFFbbFFbbFFbbFFbbp9oglpmwDKYqk8AExm35Ps8E8Fp9qpkbbabaoawp9oaialpmbezHdiOAlvCXorQLp9qpkbbabcafhbadclfgdae6mbkkk;2ileue97euo97dnaec98GgiTmbcbheinabcKfpx:ji:1S:ji:1S:ji:1S:ji:1SabpbbbglabczfgvpbbbgopmlvorxmPsCXQL358E8Fgrczp:Segwpxibbbibbbibbbibbbp9qp;6egDp;NegqaDaDp;MegDaDp;KealaopmbediwDqkzHOAKY8AEgDczp:Reczp:Sep;6eglalp;MeaDczp:Sep;6egoaop;Mearczp:Reczp:Sep;6egrarp;Mep;Kep;Kep;Lepxbbbbbbbbbbbbbbbbp:4ep;Jep;Mepxbbn0bbn0bbn0bbn0gDp;KepxFFbbFFbbFFbbFFbbgkp9oaqaop;MeaDp;Keczp:Rep9qgoaqalp;MeaDp;Keakp9oaqarp;MeaDp;Keczp:Rep9qgDpmwDKYqk8AExm35Ps8E8Fglp5eawclp:RegqpEi:T:j83ibavalp5baqpEd:T:j83ibabcwfaoaDpmbezHdiOAlvCXorQLgDp5eaqpEe:T:j83ibabaDp5baqpEb:T:j83ibabcafhbaeclfgeai6mbkkkuee97dnadcd4ae2c98GgeTmbcbhdinababpbbbgicwp:Recwp:Sep;6eaicep:SepxbbjFbbjFbbjFbbjFp9opxbbjZbbjZbbjZbbjZp:Uep;Mepkbbabczfhbadclfgdae6mbkkk:Sodw97euaec98Ghedndnadcl9hmbaeTmecbhdinabpxbbuJbbuJbbuJbbuJabpbbbgicKp:TeglaicYp:Tep9qgvcdp:Teavp9qgvclp:Teavp9qgop;6ep;Negvaicwp:RecKp:SegraipxFbbbFbbbFbbbFbbbgwp9ogDp:Uep;6ep;Mepxbbn0bbn0bbn0bbn0gqp;Kecwp:RepxbFbbbFbbbFbbbFbbp9oavaDarp:Xeaiczp:RecKp:Segip:Uep;6ep;Meaqp;Keawp9op9qavaDaraip:Uep:Xep;6ep;Meaqp;Keczp:RepxbbFbbbFbbbFbbbFbp9op9qavaoalcep:Rep9oalpxebbbebbbebbbebbbp9op9qp;6ep;Meaqp;KecKp:Rep9qpkbbabczfhbadclfgdae6mbxdkkaeTmbcbhdinabczfgkpxbFu9hbFu9hbFu9hbFu9habpbbbglakpbbbgrpmlvorxmPsCXQL358E8Fgvczp:TegqavcHp:Tep9qgicdp:Teaip9qgiclp:Teaip9qgicwp:Teaip9qgop;6ep;NegialarpmbediwDqkzHOAKY8AEgDpxFFbbFFbbFFbbFFbbglp9ograDczp:Segwp:Ueavczp:Reczp:SegDp:Xep;6ep;Mepxbbn0bbn0bbn0bbn0gvp;Kealp9oaiarawaDp:Uep:Xep;6ep;Meavp;Keczp:Rep9qgwaiaoaqcep:Rep9oaqpxebbbebbbebbbebbbp9op9qp;6ep;Meavp;Keczp:ReaiaDarp:Uep;6ep;Meavp;Kealp9op9qgipmwDKYqk8AExm35Ps8E8FpkbbabawaipmbezHdiOAlvCXorQLpkbbabcafhbadclfgdae6mbkkk9teiucbcbydj:G:cjbgeabcifc98GfgbBdj:G:cjbdndnabZbcztgd9nmbcuhiabad9RcFFifcz4nbcuSmekaehikaikkxebcj:Gdklz:zbb`,n=new Uint8Array([0,97,115,109,1,0,0,0,1,4,1,96,0,0,3,3,2,0,0,5,3,1,0,1,12,1,0,10,22,2,12,0,65,0,65,0,65,0,252,10,0,0,11,7,0,65,0,253,15,26,11]),r=new Uint8Array([32,0,65,2,1,106,34,33,3,128,11,4,13,64,6,253,10,7,15,116,127,5,8,12,40,16,19,54,20,9,27,255,113,17,42,67,24,23,146,148,18,14,22,45,70,69,56,114,101,21,25,63,75,136,108,28,118,29,73,115]);if(typeof WebAssembly!=`object`)return{supported:!1};var i=WebAssembly.validate(n)?s(t):s(e),a,o=WebAssembly.instantiate(i,{}).then(function(e){a=e.instance,a.exports.__wasm_call_ctors()});function s(e){for(var t=new Uint8Array(e.length),n=0;n<e.length;++n){var i=e.charCodeAt(n);t[n]=i>96?i-97:i>64?i-39:i+4}for(var a=0,n=0;n<e.length;++n)t[a++]=t[n]<60?r[t[n]]:(t[n]-60)*64+t[++n];return t.buffer.slice(0,a)}function c(e,t,n,r,i,a,o){var s=e.exports.sbrk,c=r+3&-4,l=s(c*i),u=s(a.length),d=new Uint8Array(e.exports.memory.buffer);d.set(a,u);var f=t(l,r,i,u,a.length);if(f==0&&o&&o(l,c,i),n.set(d.subarray(l,l+r*i)),s(l-s(0)),f!=0)throw Error(`Malformed buffer data: `+f)}var l={NONE:``,OCTAHEDRAL:`meshopt_decodeFilterOct`,QUATERNION:`meshopt_decodeFilterQuat`,EXPONENTIAL:`meshopt_decodeFilterExp`,COLOR:`meshopt_decodeFilterColor`},u={ATTRIBUTES:`meshopt_decodeVertexBuffer`,TRIANGLES:`meshopt_decodeIndexBuffer`,INDICES:`meshopt_decodeIndexSequence`},d=[],f=0;function p(e){var t={object:new Worker(e),pending:0,requests:{}};return t.object.onmessage=function(e){var n=e.data;t.pending-=n.count,t.requests[n.id][n.action](n.value),delete t.requests[n.id]},t}function m(e){for(var t=`self.ready = WebAssembly.instantiate(new Uint8Array([`+new Uint8Array(i)+`]), {}).then(function(result) { result.instance.exports.__wasm_call_ctors(); return result.instance; });self.onmessage = `+g.name+`;`+c.toString()+g.toString(),n=new Blob([t],{type:`text/javascript`}),r=URL.createObjectURL(n),a=d.length;a<e;++a)d[a]=p(r);for(var a=e;a<d.length;++a)d[a].object.postMessage({});d.length=e,URL.revokeObjectURL(r)}function h(e,t,n,r,i){for(var a=d[0],o=1;o<d.length;++o)d[o].pending<a.pending&&(a=d[o]);return new Promise(function(o,s){var c=new Uint8Array(n),l=++f;a.pending+=e,a.requests[l]={resolve:o,reject:s},a.object.postMessage({id:l,count:e,size:t,source:c,mode:r,filter:i},[c.buffer])})}function g(e){var t=e.data;self.ready.then(function(e){if(!t.id)return self.close();try{var n=new Uint8Array(t.count*t.size);c(e,e.exports[t.mode],n,t.count,t.size,t.source,e.exports[t.filter]),self.postMessage({id:t.id,count:t.count,action:`resolve`,value:n},[n.buffer])}catch(e){self.postMessage({id:t.id,count:t.count,action:`reject`,value:e})}})}return{ready:o,supported:!0,useWorkers:function(e){m(e)},decodeVertexBuffer:function(e,t,n,r,i){c(a,a.exports.meshopt_decodeVertexBuffer,e,t,n,r,a.exports[l[i]])},decodeIndexBuffer:function(e,t,n,r){c(a,a.exports.meshopt_decodeIndexBuffer,e,t,n,r)},decodeIndexSequence:function(e,t,n,r){c(a,a.exports.meshopt_decodeIndexSequence,e,t,n,r)},decodeGltfBuffer:function(e,t,n,r,i,o){c(a,a.exports[u[i]],e,t,n,r,a.exports[l[o]])},decodeGltfBufferAsync:function(e,t,n,r,i){return d.length>0?h(e,t,n,u[r],l[i]):o.then(function(){var o=new Uint8Array(e*t);return c(a,a.exports[u[r]],o,e,t,n,a.exports[l[i]]),o})}}})(),jr=1024,Mr=(e,t,n)=>t>0&&e>0?e+(t*Math.log1p(e/t)-e)*n:e,Nr=`
uniform float uSquash;
uniform float uExplode;
float axonSquash(float y) { return uSquash > 0.0 && y > 0.0 ? mix(y, uSquash * log(1.0 + y / uSquash), uExplode) : y; }
`,Pr=`
vec4 mvPosition = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition.y = axonSquash(mvPosition.y);
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;
`,Fr=`
#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
  vec4 worldPosition = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    worldPosition = instanceMatrix * worldPosition;
  #endif
  worldPosition.y = axonSquash(worldPosition.y);
  worldPosition = modelMatrix * worldPosition;
#endif
`,Ir=e=>e.replace(`#include <project_vertex>`,Pr).replace(`#include <worldpos_vertex>`,Fr);function Lr(e,t,n){Object.assign(e.uniforms,t),e.vertexShader=Ir(e.vertexShader.replace(`#include <common>`,`#include <common>
${Nr}
attribute float featureId;
uniform sampler2D uFeatA;
uniform sampler2D uFeatB;
uniform float uFeatMix;
uniform float uGrow;
uniform float uHover;
uniform float uPin;
${n===`draw`||n===`real`?`varying vec3 vFeat;
varying float vHi;`:n===`pick`?`varying float vFid;`:``}`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
{
  int fid = int(featureId + 0.5);
  ivec2 ft = ivec2(fid % ${jr}, fid / ${jr});
  vec4 fb = texelFetch(uFeatB, ft, 0);
  float fd = fb.a * 0.7; // the building's moment in the rise, 0..0.7
  transformed.y *= max(smoothstep(fd, fd + 0.3, uGrow), 0.002);
${n===`draw`||n===`real`?`  vFeat = mix(texelFetch(uFeatA, ft, 0).rgb, fb.rgb, uFeatMix);
  vHi = abs(featureId - uPin) < 0.5 ? 2.0 : (abs(featureId - uHover) < 0.5 ? 1.0 : 0.0);`:n===`pick`?`  vFid = featureId + 1.0;`:``}
}`)),n!==`depth`&&n!==`real`&&(e.fragmentShader=n===`pick`?e.fragmentShader.replace(`#include <common>`,`#include <common>
varying float vFid;`).replace(`#include <dithering_fragment>`,`#include <dithering_fragment>
${Hr}`):e.fragmentShader.replace(`#include <common>`,`#include <common>
uniform vec3 uHi;
varying vec3 vFeat;
varying float vHi;`).replace(`#include <color_fragment>`,`#include <color_fragment>
diffuseColor.rgb = mix(vFeat, uHi, vHi > 1.5 ? 0.62 : (vHi > 0.5 ? 0.3 : 0.0));`))}function Rr(e,t,n){Object.assign(e.uniforms,t),e.vertexShader=Ir(e.vertexShader.replace(`#include <common>`,`#include <common>\n${Nr}\nuniform float uGrow;\n${n?`attribute float featureId;`:``}`).replace(`#include <begin_vertex>`,n?`#include <begin_vertex>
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
}`))}function zr(e,t){let n=new qe({color:`#ffffff`,roughness:.86,metalness:0});n.clippingPlanes=t,n.clipShadows=!0,n.onBeforeCompile=t=>Lr(t,e,`draw`),n.customProgramCacheKey=()=>`axon-feature`;let r=new kt;return r.onBeforeCompile=t=>Lr(t,e,`depth`),r.customProgramCacheKey=()=>`axon-feature-depth`,{mat:n,depth:r}}function Br(e,t){let n=new He({color:`#8b5cf6`,side:1,polygonOffset:!0,polygonOffsetFactor:2,polygonOffsetUnits:2});return n.clippingPlanes=t,n.onBeforeCompile=t=>Lr(t,e,`depth`),n.customProgramCacheKey=()=>`axon-feature-cap`,n}var Vr=1<<20,Hr=`gl_FragColor = vec4(mod(vFid, 256.0), mod(floor(vFid / 256.0), 256.0), floor(vFid / 65536.0), 255.0) / 255.0;`;function Ur(e,t){let n=new He({toneMapped:!1,side:2});return n.clippingPlanes=t,n.onBeforeCompile=t=>{Rr(t,e,!0),t.vertexShader=t.vertexShader.replace(`#include <common>`,`#include <common>
varying float vFid;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>\nvFid = featureId + 1.0 + ${Vr}.0;`),t.fragmentShader=t.fragmentShader.replace(`#include <common>`,`#include <common>
varying float vFid;`).replace(`#include <dithering_fragment>`,`#include <dithering_fragment>\n${Hr}`)},n.customProgramCacheKey=()=>`axon-standing-pick`,n}function Wr(e,t){let n=new He({toneMapped:!1});return n.clippingPlanes=t,n.onBeforeCompile=t=>Lr(t,e,`pick`),n.customProgramCacheKey=()=>`axon-feature-pick`,n}function Gr(e,t){e.onBeforeCompile=e=>{Object.assign(e.uniforms,t),e.vertexShader=Ir(e.vertexShader.replace(`#include <common>`,`#include <common>\n${Nr}`))},e.customProgramCacheKey=()=>`axon-squash`}function Kr(e,t,n,r=!1){let i=e.clone();i.clippingPlanes=n,i.clipShadows=!0,i.onBeforeCompile=e=>Rr(e,t,r),i.customProgramCacheKey=()=>r?`axon-standing`:`axon-instance`;let a=new kt;return a.onBeforeCompile=e=>Rr(e,t,r),a.customProgramCacheKey=()=>r?`axon-standing-depth`:`axon-instance-depth`,{mat:i,depth:a}}function qr(e){let t=Math.max(1,Math.ceil(e/jr)),n=new ve(new Float32Array(jr*t*4),jr,t,g,_t);return n.minFilter=n.magFilter=Jt,n.generateMipmaps=!1,n.needsUpdate=!0,n}var Jr=new Map,Yr=new Map;function Xr(e,t){let n=Yr.get(e.base)??new Set;Yr.set(e.base,n),t&&n.add(t);let r=Jr.get(e.base);return r||(r=ti(e,e=>n.forEach(t=>t(e))),r.catch(()=>Jr.delete(e.base)),Jr.set(e.base,r)),t&&r.then(()=>n.delete(t),()=>n.delete(t)),r}function Zr(e,t){let n=Promise.all(e.map(e=>fetch(e))).then(t=>(t.forEach((t,n)=>{if(!t.ok||!t.body)throw Error(`${e[n]}: ${t.status}`)}),t)),r=e.map(()=>0),i=e.map(()=>0),a=e.map(()=>!1),o=!1,s=0,c=()=>t(o?i.reduce((e,t)=>e+t,0)/s:a.reduce((e,t,n)=>e+(t?1:r[n]?Math.min(1,i[n]/r[n]):0),0)/e.length);return n.then(e=>{e.forEach((e,t)=>r[t]=+(e.headers.get(`content-length`)??0)),o=r.every(e=>e>0),s=r.reduce((e,t)=>e+t,0)},()=>{}),e.map(async(e,t)=>{let r=(await n)[t].body.getReader(),o=[];for(;;){let{done:e,value:n}=await r.read();if(e)break;o.push(n),i[t]+=n.length,c()}a[t]=!0,c();let s=new Uint8Array(i[t]),l=0;for(let e of o)s.set(e,l),l+=e.length;return s.buffer})}function Qr(e){if(e instanceof lt&&e.array instanceof Float32Array&&!e.normalized)return e;let t=e.itemSize,n=new Float32Array(e.count*t),r=[e.getX,e.getY,e.getZ,e.getW];for(let i=0;i<e.count;i++)for(let a=0;a<t;a++)n[i*t+a]=r[a].call(e,i);return new lt(n,t)}function $r(e){let t=new Float32Array(e.count),n=e instanceof lt&&e.normalized?e.array:null;for(let r=0;r<e.count;r++)t[r]=n?n[r]:e.getX(r);return new lt(t,1)}var ei=new Set([`landcover`,`parcels`,`transit`]);async function ti(e,n){let{info:r}=e,i=new jn().setMeshoptDecoder(Ar),a=r.layers.some(e=>e.id===`buildings`),o=t=>fetch(e.base+t).then(e=>e.ok?e.json():[]).then(e=>Array.isArray(e)?e:[]).catch(()=>[]),s=r.layers.map((e,t)=>t),c=s.filter(e=>ei.has(r.layers[e].id));c.length===s.length&&(c=[]);let l=s.filter(e=>!c.includes(e)),u=l.some(e=>r.layers[e].id===`trees`),d=Zr(l.map(n=>t(e,r.layers[n].file)),n);d.forEach(e=>e.catch(()=>{}));let[f,p,m]=await Promise.all([a?o(`buildings.json`):Promise.resolve([]),u?o(`trees.json`):Promise.resolve([]),Promise.all(c.map(n=>oi(t(e,r.layers[n].file))))]),h=0,g=Math.max(1,f.length),_={uSquash:{value:0},uExplode:{value:0}},v={..._,uGrow:{value:0},uFeatA:{value:qr(g)},uFeatB:{value:qr(g)},uFeatMix:{value:1},uHover:{value:-1},uPin:{value:-1},uHi:{value:new U(`#7c3aed`)}},y={..._,uGrow:{value:0}},b=new Zt(new H(0,1,0),-1e6),x=new He({color:`#8b5cf6`,transparent:!0,opacity:.07,depthWrite:!1,clippingPlanes:[b]}),S=r.layers.map(e=>{let t=new z;return t.name=e.id,{info:e,kind:`flat`,group:t,meshes:[],fades:[],yMin:0,yMax:0,off:0,clip:null,sheet:!1,squashed:!1,ready:!1}}),C=[],w=[],T=[],E=[],D=p,O=null,k=async(t,n)=>{let r=S[t],o=r.info,s=ai(n),c=await i.parseAsync(s?.glb??n,e.base);c.scene.updateMatrixWorld(!0);let l=[];c.scene.traverse(e=>{let t=e;(t.isMesh||t.isLine||t.isPoints)&&l.push(t)});let u=new z,d=new Set;for(let e of l){let t=e.matrixWorld.clone();if(e.removeFromParent(),e.isInstancedMesh){let n=e,r=new G;for(let e=0;e<n.count;e++)n.getMatrixAt(e,r),n.setMatrixAt(e,r.premultiply(t));n.instanceMatrix.needsUpdate=!0,n.position.set(0,0,0),n.quaternion.identity(),n.scale.set(1,1,1),n.computeBoundingSphere(),n.computeBoundingBox()}else{let n=e.geometry;d.has(n)&&(n=n.clone());for(let e of[`position`,`normal`,`uv`])n.attributes[e]&&n.setAttribute(e,Qr(n.attributes[e]));n.applyMatrix4(t),d.add(n),e.geometry=n,e.position.set(0,0,0),e.quaternion.identity(),e.scale.set(1,1,1)}e.updateMatrix();let n=Object.keys(e.geometry.attributes).find(e=>e.startsWith(`_feature_id`));n&&e.geometry.setAttribute(`featureId`,$r(e.geometry.attributes[n])),u.add(e)}let f=[...u.children],p=f.some(e=>e.isMesh&&e.geometry.attributes.featureId),m=o.id===`buildings`||!a&&!S.some(e=>e.ready&&e.kind===`feature`),h=p&&m?`feature`:f.some(e=>e.isInstancedMesh)?`instance`:p?`standing`:`flat`,g=new Nt().setFromObject(u),b=h===`flat`?null:new Zt(new H(0,-1,0),1e6),k=[],A=h!==`flat`,j=[];for(let e of f){let t=Array.isArray(e.material)?e.material:[e.material];if(h===`feature`&&e.geometry.attributes.featureId&&e.isMesh){let{mat:t,depth:n}=zr(v,[b]);e.geometry.attributes.normal||(t.flatShading=!0),e.material=t,e.customDepthMaterial=n,e.castShadow=e.receiveShadow=!0,e.layers.enable(7),C.push(e);let r=new W(e.geometry,x);r.visible=!1,w.push(r);let i=new W(e.geometry,Br(v,[b]));i.visible=!1,T.push(i),j.push(r,i)}else if(h===`instance`&&e.isInstancedMesh||h===`standing`&&e.isMesh&&e.geometry.attributes.featureId){let n=t.map(e=>Kr(e,y,[b],h===`standing`));for(let{mat:e}of n)e.metalness=0,e.roughness=Math.max(.8,e.roughness??1);e.material=n.length>1?n.map(e=>e.mat):n[0].mat,e.customDepthMaterial=n[0].depth,e.castShadow=e.receiveShadow=!0,h===`standing`&&o.id===`trees`&&D.length&&(O??=Ur(y,[b]),e.layers.enable(7),E.push(e))}else{let n=t.map(e=>{let t=e.clone();t.userData.transparent=e.transparent;let n=s?.maps.get(c.parser.associations.get(e)?.materials??-1);return n&&(t.userData.map=!0,n.then(e=>{e&&(t.map=e,t.needsUpdate=!0)})),`metalness`in t&&(t.metalness=0),`roughness`in t&&(t.roughness=Math.max(.75,t.roughness??1)),b&&(t.clippingPlanes=[b],t.clipShadows=!0),A&&Gr(t,_),k.push(t),t});e.material=n.length>1?n:n[0],e.receiveShadow=!!e.isMesh,e.castShadow=!!e.isMesh&&o.id!==`ground`&&o.id!==`landcover`&&o.id!==`parcels`}}for(let e of j)u.add(e);let M=e=>!!e.map||e.userData.map===!0,N=h===`flat`&&k.some(M),ee=S.slice(0,t).filter(e=>e.ready),P=h===`flat`&&(o.id===`landcover`||N&&ee.some(e=>e.kind===`flat`&&e.fades.some(M)));Object.assign(r,{kind:h,meshes:f,fades:k,clip:b,sheet:P,squashed:h!==`flat`,ready:!0}),g.isEmpty()||(r.yMin=g.min.y,r.yMax=g.max.y),r.group.add(...u.children)};await Promise.all(l.map(async(e,t)=>{let n=await d[t];h+=n.byteLength,await k(e,n)})),m.forEach((e,t)=>{e&&(S[c[t]].yMin=e[0],S[c[t]].yMax=e[1])});let A=Math.max(40,r.explode?.gap_m??.09*r.size_m),j=()=>{let e=Math.max(0,...S.filter(e=>e.squashed).map(e=>e.yMax)),t=$e(e,.9*A);_.uSquash.value=t;let n=e=>e.squashed?Mr(e.yMax,t,1):e.yMax,r=0;return S.forEach((e,t)=>{if(t>0){let r=S[t-1];e.off=r.off+Math.max(0,n(r)-e.yMin)+A}r=Math.max(r,e.off+n(e))}),{squash:t,top:r}},{squash:M,top:N}=j(),ee=S.find(e=>e.kind===`feature`),P=wt(f,r.max_height_m),F=new Float32Array(g);if(C.length){let e=new Float32Array(g),t=new Float32Array(g),n=new Float32Array(g);for(let r of C){let i=r.geometry.attributes.position,a=r.geometry.attributes.featureId;for(let r=0;r<i.count;r+=3){let o=Math.round(a.getX(r));o<0||o>=g||(e[o]+=i.getX(r),t[o]+=i.getZ(r),n[o]++)}}let i=r.size_m*.71;for(let r=0;r<g;r++){let a=n[r]?Math.hypot(e[r]/n[r],t[r]/n[r])/i:.5,o=Math.min(1,(f[r]?.height_m??10)/P.maxH);F[r]=Math.min(1,.75*a+.25*Math.sqrt(o)+(r*0x9e3779b1>>>0)/2**32*.08)}}let te=v.uFeatB.value,I=te.image.data;Ut(f.length?f:[{id:``}],`clay`,P,I);for(let e=0;e<g;e++)I[e*4+3]=F[e];v.uFeatA.value.image.data.set(I),v.uFeatA.value.needsUpdate=te.needsUpdate=!0;let L={ref:e,layers:S,buildings:f,trees:D,stats:P,features:C,treeMeshes:E,get treePick(){return O},ghosts:w,caps:T,ghostClip:b,feature:v,instance:y,pick:Wr(v,ee?.clip?[ee.clip]:[]),squash:M,top:N,featureTop:ee?ee.yMax:r.max_height_m,bytes:h,complete:c.length===0,rest:()=>ne()},R=c.length?null:Promise.resolve(),ne=()=>R??=(async()=>{let n=!u&&c.some(e=>r.layers[e].id===`trees`)?o(`trees.json`).then(e=>void D.push(...e)):Promise.resolve();await Promise.all(c.map(async i=>{let a=await Zr([t(e,r.layers[i].file)],()=>{})[0];r.layers[i].id===`trees`&&await n;let[o,s]=[S[i].yMin,S[i].yMax];await k(i,a),h+=a.byteLength,L.bytes=h,(Math.abs(S[i].yMin-o)>.5||Math.abs(S[i].yMax-s)>.5)&&(L.squash=j().squash)})),L.complete=!0})().catch(e=>{throw R=null,e});return L}var ni={5120:127,5121:255,5122:32767,5123:65535},ri={9728:Jt,9729:Pe,9984:nt,9985:Le,9986:Xe,9987:je},ii={33071:cn,33648:yt,10497:oe};function ai(e){if(typeof createImageBitmap>`u`||e.byteLength<20)return null;let t=new DataView(e);if(t.getUint32(0,!0)!==0x46546c67||t.getUint32(16,!0)!==0x4e4f534a)return null;let n=t.getUint32(12,!0),r=JSON.parse(new TextDecoder().decode(new Uint8Array(e,20,n)));if(!r.images?.length||!r.textures?.length||!r.materials||!r.bufferViews)return null;let a=new Set([`name`,`pbrMetallicRoughness`,`doubleSided`,`alphaMode`,`alphaCutoff`,`extras`]),o=20+n+8,s=new Map;for(let[t,n]of r.materials.entries()){if(Object.keys(n).some(e=>!a.has(e)))return null;let c=n.pbrMetallicRoughness;if(c&&(`metallicRoughnessTexture`in c||`extensions`in c))return null;let l=c?.baseColorTexture;if(!l)continue;let u=r.textures[l.index],d=u?r.images[u.source??-1]:void 0;if(l.texCoord||l.extensions||!u||u.extensions||!d||d.uri||d.bufferView==null)return null;let f=r.bufferViews[d.bufferView],p=new Uint8Array(e,o+(f.byteOffset??0),f.byteLength),m=r.samplers?.[u.sampler??-1]??{};s.set(t,createImageBitmap(new Blob([p],{type:d.mimeType??`image/jpeg`}),{premultiplyAlpha:`none`,colorSpaceConversion:`none`}).then(e=>{let t=new un(e);return t.flipY=!1,t.colorSpace=i,t.magFilter=m.magFilter===9728?Jt:Pe,t.minFilter=ri[m.minFilter??9987]??1008,t.wrapS=ii[m.wrapS??10497]??1e3,t.wrapT=ii[m.wrapT??10497]??1e3,t.generateMipmaps=t.minFilter!==1003&&t.minFilter!==1006,t.needsUpdate=!0,t},()=>null)),delete c.baseColorTexture}if(!s.size)return null;delete r.textures,delete r.images,delete r.samplers;let c=new TextEncoder().encode(JSON.stringify(r)),l=c.length+3&-4,u=new Uint8Array(e,20+n),d=new Uint8Array(20+l+u.length),f=new DataView(d.buffer);return f.setUint32(0,0x46546c67,!0),f.setUint32(4,2,!0),f.setUint32(8,d.length,!0),f.setUint32(12,l,!0),f.setUint32(16,0x4e4f534a,!0),d.set(c,20),d.fill(32,20+c.length,20+l),d.set(u,20+l),{glb:d.buffer,maps:s}}async function oi(e,t=16384){try{let n=await fetch(e,{headers:{Range:`bytes=0-${t-1}`}});if(!n.ok||!n.body)return null;let r=n.body.getReader(),i=new Uint8Array,a=20,o=-1;for(;i.length<a;){let{done:e,value:t}=await r.read();if(e)break;let n=new Uint8Array(i.length+t.length);if(n.set(i),n.set(t,i.length),i=n,o<0&&i.length>=20){let e=new DataView(i.buffer);if(e.getUint32(0,!0)!==0x46546c67||e.getUint32(16,!0)!==0x4e4f534a)break;o=e.getUint32(12,!0),a=20+o}}return r.cancel().catch(()=>{}),o>=0&&i.length<a&&a>t&&a<=1<<20?oi(e,a):o<0||i.length<a?null:si(JSON.parse(new TextDecoder().decode(i.subarray(20,20+o))))}catch{return null}}function si(e){let t=e.scenes?.[e.scene??0]?.nodes;if(!t||!e.nodes||!e.meshes||!e.accessors)return null;let n=1/0,r=-1/0,i=new H,a=(t,o)=>{let s=e.nodes[t];if(!s||s.extensions?.EXT_mesh_gpu_instancing)return!1;let c=s.matrix?new G().fromArray(s.matrix):new G().compose(new H().fromArray(s.translation??[0,0,0]),new en().fromArray(s.rotation??[0,0,0,1]),new H().fromArray(s.scale??[1,1,1])),l=o.clone().multiply(c);if(s.mesh!=null)for(let t of e.meshes[s.mesh]?.primitives??[]){let a=e.accessors[t.attributes.POSITION];if(!a?.min||!a?.max)return!1;let o=a.normalized?1/(ni[a.componentType]??1):1;for(let e=0;e<8;e++)i.set(e&1?a.max[0]:a.min[0],e&2?a.max[1]:a.min[1],e&4?a.max[2]:a.min[2]).multiplyScalar(o).applyMatrix4(l),n=Math.min(n,i.y),r=Math.max(r,i.y)}return(s.children??[]).every(e=>a(e,l))},o=new G;return!t.every(e=>a(e,o))||!Number.isFinite(n)?null:[n,r]}Yt.line={worldUnits:{value:1},linewidth:{value:1},resolution:{value:new V},dashOffset:{value:0},dashScale:{value:1},dashSize:{value:1},gapSize:{value:1}},bt.line={uniforms:Te.merge([Yt.common,Yt.fog,Yt.line]),vertexShader:`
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
		`};var ci=class extends R{constructor(e){super({type:`LineMaterial`,uniforms:Te.clone(bt.line.uniforms),vertexShader:bt.line.vertexShader,fragmentShader:bt.line.fragmentShader,clipping:!0}),this.isLineMaterial=!0,this.setValues(e)}get color(){return this.uniforms.diffuse.value}set color(e){this.uniforms.diffuse.value=e}get worldUnits(){return`WORLD_UNITS`in this.defines}set worldUnits(e){e===!0!==this.worldUnits&&(this.needsUpdate=!0),e===!0?this.defines.WORLD_UNITS=``:delete this.defines.WORLD_UNITS}get linewidth(){return this.uniforms.linewidth.value}set linewidth(e){this.uniforms.linewidth&&(this.uniforms.linewidth.value=e)}get dashed(){return`USE_DASH`in this.defines}set dashed(e){e===!0!==this.dashed&&(this.needsUpdate=!0),e===!0?this.defines.USE_DASH=``:delete this.defines.USE_DASH}get dashScale(){return this.uniforms.dashScale.value}set dashScale(e){this.uniforms.dashScale.value=e}get dashSize(){return this.uniforms.dashSize.value}set dashSize(e){this.uniforms.dashSize.value=e}get dashOffset(){return this.uniforms.dashOffset.value}set dashOffset(e){this.uniforms.dashOffset.value=e}get gapSize(){return this.uniforms.gapSize.value}set gapSize(e){this.uniforms.gapSize.value=e}get opacity(){return this.uniforms.opacity.value}set opacity(e){this.uniforms&&(this.uniforms.opacity.value=e)}get resolution(){return this.uniforms.resolution.value}set resolution(e){this.uniforms.resolution.value.copy(e)}get alphaToCoverage(){return`USE_ALPHA_TO_COVERAGE`in this.defines}set alphaToCoverage(e){this.defines&&(e===!0!==this.alphaToCoverage&&(this.needsUpdate=!0),e===!0?this.defines.USE_ALPHA_TO_COVERAGE=``:delete this.defines.USE_ALPHA_TO_COVERAGE)}},li=new Nt,ui=new H,di=class extends k{constructor(){super(),this.isLineSegmentsGeometry=!0,this.type=`LineSegmentsGeometry`,this.setIndex([0,2,1,2,3,1,2,4,3,4,5,3,4,6,5,6,7,5]),this.setAttribute(`position`,new se([-1,2,0,1,2,0,-1,1,0,1,1,0,-1,0,0,1,0,0,-1,-1,0,1,-1,0],3)),this.setAttribute(`uv`,new se([-1,2,1,2,-1,1,1,1,-1,-1,1,-1,-1,-2,1,-2],2))}applyMatrix4(e){let t=this.attributes.instanceStart,n=this.attributes.instanceEnd;return t!==void 0&&(t.applyMatrix4(e),n.applyMatrix4(e),t.needsUpdate=!0),this.boundingBox!==null&&this.computeBoundingBox(),this.boundingSphere!==null&&this.computeBoundingSphere(),this}setPositions(e){let t;e instanceof Float32Array?t=e:Array.isArray(e)&&(t=new Float32Array(e));let n=new I(t,6,1);return this.setAttribute(`instanceStart`,new c(n,3,0)),this.setAttribute(`instanceEnd`,new c(n,3,3)),this.instanceCount=this.attributes.instanceStart.count,this.computeBoundingBox(),this.computeBoundingSphere(),this}setColors(e){let t;e instanceof Float32Array?t=e:Array.isArray(e)&&(t=new Float32Array(e));let n=new I(t,6,1);return this.setAttribute(`instanceColorStart`,new c(n,3,0)),this.setAttribute(`instanceColorEnd`,new c(n,3,3)),this}fromWireframeGeometry(e){return this.setPositions(e.attributes.position.array),this}fromEdgesGeometry(e){return this.setPositions(e.attributes.position.array),this}fromMesh(e){return this.fromWireframeGeometry(new j(e.geometry)),this}fromLineSegments(e){let t=e.geometry;return this.setPositions(t.attributes.position.array),this}computeBoundingBox(){this.boundingBox===null&&(this.boundingBox=new Nt);let e=this.attributes.instanceStart,t=this.attributes.instanceEnd;e!==void 0&&t!==void 0&&(this.boundingBox.setFromBufferAttribute(e),li.setFromBufferAttribute(t),this.boundingBox.union(li))}computeBoundingSphere(){this.boundingSphere===null&&(this.boundingSphere=new te),this.boundingBox===null&&this.computeBoundingBox();let e=this.attributes.instanceStart,t=this.attributes.instanceEnd;if(e!==void 0&&t!==void 0){let n=this.boundingSphere.center;this.boundingBox.getCenter(n);let r=0;for(let i=0,a=e.count;i<a;i++)ui.fromBufferAttribute(e,i),r=Math.max(r,n.distanceToSquared(ui)),ui.fromBufferAttribute(t,i),r=Math.max(r,n.distanceToSquared(ui));this.boundingSphere.radius=Math.sqrt(r),isNaN(this.boundingSphere.radius)&&console.error(`THREE.LineSegmentsGeometry.computeBoundingSphere(): Computed radius is NaN. The instanced position data is likely to have NaN values.`,this)}}toJSON(){}},fi=new S,pi=new H,mi=new H,Y=new S,X=new S,hi=new S,gi=new H,_i=new G,Z=new C,vi=new H,yi=new Nt,bi=new te,xi=new S,Si,Ci;function wi(e,t,n){return xi.set(0,0,-t,1).applyMatrix4(e.projectionMatrix),xi.multiplyScalar(1/xi.w),xi.x=Ci/n.width,xi.y=Ci/n.height,xi.applyMatrix4(e.projectionMatrixInverse),xi.multiplyScalar(1/xi.w),Math.abs(Math.max(xi.x,xi.y))}function Ti(e,t){let n=e.matrixWorld,r=e.geometry,i=r.attributes.instanceStart,a=r.attributes.instanceEnd,o=Math.min(r.instanceCount,i.count);for(let r=0,s=o;r<s;r++){Z.start.fromBufferAttribute(i,r),Z.end.fromBufferAttribute(a,r),Z.applyMatrix4(n);let o=new H,s=new H;Si.distanceSqToSegment(Z.start,Z.end,s,o),s.distanceTo(o)<Ci*.5&&t.push({point:s,pointOnLine:o,distance:Si.origin.distanceTo(s),object:e,face:null,faceIndex:r,uv:null,uv1:null})}}function Ei(e,t,n){let r=t.projectionMatrix,i=e.material.resolution,a=e.matrixWorld,o=e.geometry,s=o.attributes.instanceStart,c=o.attributes.instanceEnd,l=Math.min(o.instanceCount,s.count),u=-t.near;Si.at(1,hi),hi.w=1,hi.applyMatrix4(t.matrixWorldInverse),hi.applyMatrix4(r),hi.multiplyScalar(1/hi.w),hi.x*=i.x/2,hi.y*=i.y/2,hi.z=0,gi.copy(hi),_i.multiplyMatrices(t.matrixWorldInverse,a);for(let t=0,o=l;t<o;t++){if(Y.fromBufferAttribute(s,t),X.fromBufferAttribute(c,t),Y.w=1,X.w=1,Y.applyMatrix4(_i),X.applyMatrix4(_i),Y.z>u&&X.z>u)continue;if(Y.z>u){let e=Y.z-X.z,t=(Y.z-u)/e;Y.lerp(X,t)}else if(X.z>u){let e=X.z-Y.z,t=(X.z-u)/e;X.lerp(Y,t)}Y.applyMatrix4(r),X.applyMatrix4(r),Y.multiplyScalar(1/Y.w),X.multiplyScalar(1/X.w),Y.x*=i.x/2,Y.y*=i.y/2,X.x*=i.x/2,X.y*=i.y/2,Z.start.copy(Y),Z.start.z=0,Z.end.copy(X),Z.end.z=0;let o=Z.closestPointToPointParameter(gi,!0);Z.at(o,vi);let l=Tt.lerp(Y.z,X.z,o),d=l>=-1&&l<=1,f=gi.distanceTo(vi)<Ci*.5;if(d&&f){Z.start.fromBufferAttribute(s,t),Z.end.fromBufferAttribute(c,t),Z.start.applyMatrix4(a),Z.end.applyMatrix4(a);let r=new H,i=new H;Si.distanceSqToSegment(Z.start,Z.end,i,r),n.push({point:i,pointOnLine:r,distance:Si.origin.distanceTo(i),object:e,face:null,faceIndex:t,uv:null,uv1:null})}}}var Di=class extends W{constructor(e=new di,t=new ci({color:Math.random()*0xffffff})){super(e,t),this.isLineSegments2=!0,this.type=`LineSegments2`}computeLineDistances(){let e=this.geometry,t=e.attributes.instanceStart,n=e.attributes.instanceEnd,r=new Float32Array(2*t.count);for(let e=0,i=0,a=t.count;e<a;e++,i+=2)pi.fromBufferAttribute(t,e),mi.fromBufferAttribute(n,e),r[i]=i===0?0:r[i-1],r[i+1]=r[i]+pi.distanceTo(mi);let i=new I(r,2,1);return e.setAttribute(`instanceDistanceStart`,new c(i,1,0)),e.setAttribute(`instanceDistanceEnd`,new c(i,1,1)),this}raycast(e,t){let n=this.material.worldUnits,r=e.camera;if(r===null&&!n&&console.error(`LineSegments2: "Raycaster.camera" needs to be set in order to raycast against LineSegments2 while worldUnits is set to false.`),n===!1&&(this.material.resolution.x===0||this.material.resolution.y===0))return;let i=e.params.Line2===void 0?0:e.params.Line2.threshold||0;Si=e.ray;let a=this.matrixWorld,o=this.geometry,s=this.material;Ci=s.linewidth+i,o.boundingSphere===null&&o.computeBoundingSphere(),bi.copy(o.boundingSphere).applyMatrix4(a);let c;if(c=n?Ci*.5:wi(r,Math.max(r.near,bi.distanceToPoint(Si.origin)),s.resolution),bi.radius+=c,Si.intersectsSphere(bi)===!1)return;o.boundingBox===null&&o.computeBoundingBox(),yi.copy(o.boundingBox).applyMatrix4(a);let l;l=n?Ci*.5:wi(r,Math.max(r.near,yi.distanceToPoint(Si.origin)),s.resolution),yi.expandByScalar(l),Si.intersectsBox(yi)!==!1&&(n?Ti(this,t):Ei(this,r,t))}onBeforeRender(e){let t=this.material.uniforms;t&&t.resolution&&(e.getViewport(fi),this.material.uniforms.resolution.value.set(fi.z,fi.w))}},Oi=new H,ki=class{cell=4;n;h;half;top=0;constructor(e,t){this.half=t/2,this.n=Math.ceil(t/this.cell),this.h=new Float32Array(this.n*this.n);let n=this.n;for(let t of e){let e=t.userData.axonDrawGeometry??t.geometry,r=e.attributes.position.array,i=e.index?.array,a=(i?i.length:r.length/3)/3;for(let e=0;e<a;e++){let t=1/0,a=-1/0,o=1/0,s=-1/0,c=-1/0;for(let n=0;n<3;n++){let l=i?i[e*3+n]:e*3+n,u=r[l*3],d=r[l*3+1],f=r[l*3+2];u<t&&(t=u),u>a&&(a=u),f<o&&(o=f),f>s&&(s=f),d>c&&(c=d)}let l=Math.max(0,Math.floor((t+this.half)/this.cell)),u=Math.min(n-1,Math.floor((a+this.half)/this.cell)),d=Math.max(0,Math.floor((o+this.half)/this.cell)),f=Math.min(n-1,Math.floor((s+this.half)/this.cell));for(let e=d;e<=f;e++)for(let t=l;t<=u;t++){let r=e*n+t;c>this.h[r]&&(this.h[r]=c)}c>this.top&&(this.top=c)}}}at(e,t){let n=Math.floor((e+this.half)/this.cell),r=Math.floor((t+this.half)/this.cell);return n<0||r<0||n>=this.n||r>=this.n?0:this.h[r*this.n+n]}march(e,t,n){if(t.y>=-1e-4)return!1;let r=Math.max(0,(this.top+1-e.y)/t.y),i=Math.hypot(t.x,t.z),a=i>1e-6?this.cell*.5/i:(this.top+1)/-t.y,o=-e.y/t.y;for(let i=0;i<4e3&&r<=o;i++,r+=a){let i=e.x+t.x*r,a=e.y+t.y*r,o=e.z+t.z*r;if(Math.abs(i)>this.half||Math.abs(o)>this.half){if(i>this.half&&t.x>0||i<-this.half&&t.x<0||o>this.half&&t.z>0||o<-this.half&&t.z<0)return!1}else if(a<=this.at(i,o))return n.set(i,a,o),!0}return Math.abs(e.x+t.x*o)>this.half||Math.abs(e.z+t.z*o)>this.half?!1:(n.copy(e).addScaledVector(t,o),!0)}},Ai=new H,ji=new H,Mi=new H;function Ni(e,t,n,r,i=7){r.length=0;for(let a=0;a<i;a++)for(let o=0;o<i;o++){let s=a/(i-1)*2-1,c=o/(i-1)*2-1;if(Ai.set(s,c,-1).unproject(e),ji.set(s,c,1).unproject(e).sub(Ai).normalize(),Math.abs(ji.y)<.001)return null;Ai.sub(n),t.march(Ai,ji,Mi)&&r.push(Mi.clone().add(n))}return r}var Pi=class{rect=null;texel=1;x=new H;y=new H;z=new H;update(e,t,n,r){let i=e.position,a=e.target.position;this.z.subVectors(i,a).normalize(),this.x.crossVectors(e.shadow.camera.up,this.z),this.x.lengthSq()<1e-8&&this.x.set(1,0,0),this.x.normalize(),this.y.crossVectors(this.z,this.x);let o=n;if(t&&t.length){o={l:1/0,r:-1/0,b:1/0,t:-1/0};for(let e of t){Oi.subVectors(e,i);let t=Oi.dot(this.x),n=Oi.dot(this.y);o.l=Math.min(o.l,t),o.r=Math.max(o.r,t),o.b=Math.min(o.b,n),o.t=Math.max(o.t,n)}(o.r-o.l)*(o.t-o.b)>.35*(n.r-n.l)*(n.t-n.b)&&(o=n)}let s=this.rect,c=s&&o.l>=s.l&&o.r<=s.r&&o.b>=s.b&&o.t<=s.t,l=e=>(e.r-e.l)*(e.t-e.b);if(s&&c&&(o===n?s===n||l(s)>=l(n)*.999:l(s)<5*l(o)))return!1;let u;if(o===n)u=n;else{let e=(o.r-o.l)*.3+12,t=(o.t-o.b)*.3+12,n=Math.max(o.r-o.l+2*e,o.t-o.b+2*t),i=n/r,a=(o.l+o.r)/2,s=(o.b+o.t)/2,c=e=>Math.round(e/i)*i;u={l:c(a-n/2),r:c(a-n/2)+n,b:c(s-n/2),t:c(s-n/2)+n}}this.rect=u,this.texel=(u.r-u.l)/r;let d=e.shadow.camera;return d.left=u.l,d.right=u.r,d.bottom=u.b,d.top=u.t,d.updateProjectionMatrix(),!0}reset(){this.rect=null}},Fi=new U(`#e9e6df`),Ii=1.6,Li=.85,Ri=3.5,zi=1,Bi=.005,Vi=.8,Hi=.12,Ui=`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,Wi=`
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
  vec3 betaR = totalRayleigh * (${zi.toFixed(3)} - (1.0 - sunfade));
  vec3 betaM = 0.434 * (0.2 * ${Ri.toFixed(3)} * 10E-18) * MieConst * ${Bi.toFixed(4)};
  float zen = acos(max(0.0, d.y));
  float inv = 1.0 / (cos(zen) + 0.15 * pow(93.885 - zen * 180.0 / pi, -1.253));
  vec3 Fex = exp(-(betaR * rayleighZenithLength * inv + betaM * mieZenithLength * inv));
  float cosT = dot(d, s);
  vec3 bRT = betaR * rayleighPhase(cosT * 0.5 + 0.5);
  vec3 bMT = betaM * hgPhase(cosT, ${Vi.toFixed(3)});
  vec3 Lin = pow(sunE * ((bRT + bMT) / (betaR + betaM)) * (1.0 - Fex), vec3(1.5));
  Lin *= mix(vec3(1.0), pow(sunE * ((bRT + bMT) / (betaR + betaM)) * Fex, vec3(0.5)), clamp(pow(1.0 - s.y, 5.0), 0.0, 1.0));
  vec3 c = (Lin + vec3(0.1) * Fex) * 0.04 + vec3(0.0, 0.0003, 0.00075);
  // a city sky: half the saturation, and the haze band along (and below) the horizon
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, 0.42);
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
}`,Gi=[.2126,.7152,.0722],Ki=class{gl;env;irradiance=0;big;small;pmrem;cube;mat;quad;cam=new ct(-1,1,1,-1,0,1);px;sun=new H(0,-2,0);scale=1;nightL=0;last=-1e9;constructor(e,t,n){this.gl=e,this.big=new Ft(512,256,{type:ie,depthBuffer:!1,generateMipmaps:!1}),this.big.texture.mapping=303,this.big.texture.minFilter=this.big.texture.magFilter=Pe,this.small=new Ft(32,16,{type:_t,depthBuffer:!1,generateMipmaps:!1}),this.px=new Float32Array(2048),this.mat=new R({vertexShader:Ui,fragmentShader:Wi,uniforms:{uSun:{value:new H},uHaze:{value:new U},uHazeAmt:{value:0},uScale:{value:1},uNightL:{value:0}},depthTest:!1,depthWrite:!1}),this.quad=new W(new sn(2,2),this.mat),this.quad.frustumCulled=!1,this.pmrem=new Je(e),this.draw(t,!1),this.scale=n/Math.max(1e-6,this.irradiance),this.irradiance=n,this.nightL=Hi*n/Math.PI,this.mat.uniforms.uScale.value=this.scale,this.cube=this.pmrem.fromEquirectangular(this.render(this.big)),this.env=this.cube.texture,this.sun.copy(t)}update(e,t=!1){if(e.angleTo(this.sun)<.002)return!1;let n=performance.now();return!t&&n-this.last<100?!1:(this.last=n,this.sun.copy(e),this.draw(e,!0),this.pmrem.fromEquirectangular(this.render(this.big),this.cube),!0)}static transmittance(e,t){let n=Math.acos(Math.max(0,Math.min(1,e.y))),r=1/(Math.cos(n)+.15*Math.max(.001,93.885-n*180/Math.PI)**-1.253),i=[5804542996261093e-21,13562911419845635e-21,30265902468824876e-21],a=[183999185144339.78,277980239196605.28,407904795438610.94],o=.434*(.2*Ri*1e-17)*Bi,s=e=>Math.exp(-(i[e]*zi*8400*r+o*a[e]*1250*r));return t.set(s(0),s(1),s(2))}dispose(){this.big.dispose(),this.small.dispose(),this.cube.dispose(),this.pmrem.dispose(),this.mat.dispose(),this.quad.geometry.dispose()}draw(e,t){let n=this.mat.uniforms;n.uSun.value.copy(e),n.uScale.value=1,n.uHazeAmt.value=0,n.uNightL.value=0;let r=this.measure();n.uHaze.value.copy(Fi).multiplyScalar(r/Math.PI*Ii),n.uHazeAmt.value=Li,n.uNightL.value=t?this.nightL:0,this.irradiance=this.measure()*(t?this.scale:1),n.uScale.value=t?this.scale:1}render(e){let t=this.gl,n=t.getRenderTarget(),r=t.xr.enabled,i=t.autoClear;return t.xr.enabled=!1,t.autoClear=!0,t.setRenderTarget(e),t.render(this.quad,this.cam),t.setRenderTarget(n),t.xr.enabled=r,t.autoClear=i,e.texture}measure(){this.render(this.small),this.gl.readRenderTargetPixels(this.small,0,0,32,16,this.px);let e=0;for(let t=8;t<16;t++){let n=((t+.5)/16-.5)*Math.PI,r=2*Math.PI/32*(Math.PI/16)*Math.cos(n);for(let i=0;i<32;i++){let a=(t*32+i)*4;e+=(Gi[0]*this.px[a]+Gi[1]*this.px[a+1]+Gi[2]*this.px[a+2])*Math.sin(n)*r}}return e}};async function qi(e,t){let n=await fetch(e);if(!n.ok)throw Error(`${e}: ${n.status}`);let r=await n.blob(),a=await createImageBitmap(r,{imageOrientation:`flipY`,premultiplyAlpha:`none`,colorSpaceConversion:`none`}),o=new un(a);return o.flipY=!1,o.colorSpace=t?i:``,o.generateMipmaps=!0,o.minFilter=je,o.magFilter=Pe,o.needsUpdate=!0,o}async function Ji(e,t){let n=await qi(e,!1);return n.wrapS=n.wrapT=oe,n.anisotropy=t,n}function Yi(e=[128,128,128,255]){let t=new ve(new Uint8Array(e),1,1,g);return t.needsUpdate=!0,t}var Xi=4,Zi=.35,Qi=8,$i=class{base;info;bounds;overviewPx;aniso;slots=[];tiles=new Map;frame=0;grid;constructor(e,t,n,r,i,a){this.base=e,this.info=t,this.bounds=n,this.overviewPx=r,this.aniso=a,this.grid=t.grid;for(let e=0;e<Xi;e++)this.slots.push({tex:{value:i},slot:new S(-1,-1,0,0),key:null,target:0})}url(e,t){return`${this.base}${this.info.dir}/${this.info.pattern.replace(`{col}`,String(e)).replace(`{row}`,String(t))}`}update(e,t){this.frame++;let n=e.slice(0,Xi).map(([e,t])=>`${e},${t}`);for(let[t,n]of e.slice(0,Xi)){let e=`${t},${n}`,r=this.tiles.get(e);if(r||(r={key:e,col:t,row:n,tex:null,loading:!1,used:this.frame},this.tiles.set(e,r)),r.used=this.frame,!r.tex&&!r.loading&&!r.failed){r.loading=!0;let e=r;qi(this.url(t,n),!0).then(t=>{t.anisotropy=this.aniso,t.wrapS=t.wrapT=cn,e.tex=t}).catch(t=>{console.warn(`photo tile:`,t),e.failed=!0}).finally(()=>e.loading=!1)}}for(let e of this.slots)e.target=e.key&&n.includes(e.key)?1:0;for(let e of n){let t=this.tiles.get(e);if(!t?.tex||this.slots.some(t=>t.key===e))continue;let n=this.slots.find(e=>!e.key||e.target===0&&e.slot.z<=.001);n&&(n.key=e,n.tex.value=t.tex,n.slot.set(t.col,t.row,0,0),n.target=1)}let r=Math.min(1,t/Zi);for(let e of this.slots)e.slot.z+=Math.sign(e.target-e.slot.z)*Math.min(Math.abs(e.target-e.slot.z),r),e.target===0&&e.slot.z<=.001&&e.key&&(e.key=null,e.slot.set(-1,-1,0,0));if(this.tiles.size>Qi){let e=[...this.tiles.values()].filter(e=>e.tex&&!this.slots.some(t=>t.key===e.key)).sort((e,t)=>e.used-t.used);for(let t of e.slice(0,this.tiles.size-Qi))t.tex?.dispose(),(t.tex?.image)?.close?.(),this.tiles.delete(t.key)}}wanted(e,t,n){let[r,i,a,o]=this.bounds;if(n*((a-r)/this.overviewPx)<1.6)return[];let s=1/0,c=-1/0,l=1/0,u=-1/0;for(let t of e)s=Math.min(s,t.x),c=Math.max(c,t.x),l=Math.min(l,t.y),u=Math.max(u,t.y);let d=this.grid,f=(a-r)/d,p=(o-i)/d,m=e=>Math.floor((e-r)/f),h=e=>Math.floor((o+e)/p),g=[];for(let e=Math.max(0,m(s));e<=Math.min(d-1,m(c));e++)for(let n=Math.max(0,h(l));n<=Math.min(d-1,h(u));n++){let i=r+(e+.5)*f,a=-(o-(n+.5)*p);g.push({c:e,r:n,d:Math.hypot(i-t.x,a-t.y)})}return g.sort((e,t)=>e.d-t.d).map(e=>[e.c,e.r])}dispose(){for(let e of this.tiles.values())e.tex?.dispose();this.tiles.clear()}},ea=2048,ta=class{target;matrix=new G;cam;bias=new G().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);constructor(e,t){this.target=new Ft(ea,ea,{depthBuffer:!0,generateMipmaps:!1}),this.target.depthTexture=new d(ea,ea,T),this.target.depthTexture.minFilter=this.target.depthTexture.magFilter=Jt;let n=e*1.45+t;this.cam=new ct(-n,n,n,-n,1,6e3)}render(e,t,n,r){r.updateWorldMatrix(!0,!1);let i=new H().setFromMatrixPosition(r.matrixWorld);this.cam.position.copy(i).addScaledVector(n,3e3),this.cam.up.set(0,1,0),Math.abs(n.y)>.999&&this.cam.up.set(0,0,-1),this.cam.lookAt(i),this.cam.updateMatrixWorld(),this.cam.updateProjectionMatrix(),this.matrix.copy(this.bias).multiply(this.cam.projectionMatrix).multiply(this.cam.matrixWorldInverse).multiply(r.matrixWorld);let a=[];t.traverse(e=>{let t=e;t.isMesh&&t.customDepthMaterial&&(a.push([t,t.material]),t.material=t.customDepthMaterial)});let o=e.getRenderTarget(),s=[e.shadowMap.autoUpdate,e.shadowMap.needsUpdate];e.shadowMap.autoUpdate=e.shadowMap.needsUpdate=!1,e.setRenderTarget(this.target),e.clear(!0,!0,!1),e.render(t,this.cam),e.setRenderTarget(o),[e.shadowMap.autoUpdate,e.shadowMap.needsUpdate]=s;for(let[e,t]of a)e.material=t}dispose(){this.target.depthTexture?.dispose(),this.target.dispose()}},na=`
uniform sampler2D uPhoto;
uniform vec4 uPhotoBounds;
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
  float t = 1.0 / ${ea}.0;
  float sh = 0.0;
  for (int i = -1; i <= 1; i++)
    for (int j = -1; j <= 1; j++)
      sh += step(texture2D(uTreeShade, s.xy + vec2(float(i), float(j)) * t).r, s.z - 0.0004);
  return sh / 9.0;
}

// the photo as the Blender renders show it: a touch more saturated (photo_material sat 1.08), and as flown (unlit) at
// the exposure where a white roof in full sun is 0.92 (realLook.ts FULL)
const float RL_FULL = 0.92;
vec3 photoLook(vec3 c) { float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); return max(mix(vec3(l), c, 1.08), 0.0); }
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
`,ra=`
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
`,ia=`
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
    vec3 brickAvg = mix(mix(cWall, b2, 0.5), vec3(0.479, 0.429, 0.356), 0.16);
    if (brick > 0.5) {
      float bfar = smoothstep(0.008, 0.03, fw);
      wallCol = brickAvg;
      if (bfar < 1.0) {
        float row = floor(v / 0.075);
        float bx = (u + mod(row, 2.0) * 0.1075) / 0.215;
        float mort = (fract(bx) * 0.215 < 0.012 || fract(v / 0.075) * 0.075 < 0.012) ? 1.0 : 0.0;
        vec3 bc = mix(mix(cWall, b2, rl_hash(vec3(floor(bx), row, fseed))), vec3(0.479, 0.429, 0.356), mort);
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
    float grime = 0.12;
    if (nfar < 1.0) {
      float streak = rl_fbm(vec3(u * 1.3 * 3.0, v * 0.05 * 3.0, fseed * 5.0));
      grime = mix(clamp(streak * 1.6 - 0.55, 0.0, 1.0) * 0.45, 0.12, nfar);
    }
    float low = clamp(1.0 - v / 3.0, 0.0, 1.0);
    wallCol = mix(wallCol, rl_hsv(wallCol, 0.85, 0.62), clamp(grime + low * 0.25, 0.0, 1.0));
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
    float coat = mix(mix(0.16, 0.38, rnd), mix(0.42, 0.62, panel), curtain);
    coat = mix(mix(0.27, 0.625, curtain), coat, vary) * isGlass * (1.0 - blindOn * 0.5);
    coat += curtain * cwSpan * (1.0 - cwMull) * 0.3; // spandrel glass reflects too
    vec3 tilt = tW * (panel - 0.5) * 0.09 + vec3(0.0, 1.0, 0.0) * (panel2 - 0.5) * 0.07; // panels never quite flush: each catches its own bit of sky and cloud
    rlGN = normalize(nW + tilt * vary + tW * 0.035 * sin(vWP.y * 0.21 + seed) * curtain);
    vec3 refl = mix(vec3(0.3967, 0.4564, 0.5089), rl_hsv(cGlass, 0.5, 1.5) + 0.06, curtain);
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
    rlVis = mix(0.16, 0.6, smoothstep(0.0, 140.0, v)) * (1.0 - 0.35 * reveal);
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
`,aa=`
{
  vec3 Vw = inverseTransformDirection(isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition), viewMatrix);
  vec3 r = reflect(-Vw, rlGN);
  r.y = abs(r.y) * 0.9 + 0.12;
  r = normalize(r);
  float fres = pow(1.0 - clamp(dot(rlGN, Vw), 0.0, 1.0), 5.0);
  float coat = clamp(rlCoat + fres * 0.35 * step(0.001, rlCoat), 0.0, 1.0);
  if (coat > 0.001) {
#ifdef ENVMAP_TYPE_PMREM
    vec3 sky = textureLod(envMap, envMapRotation * r, roughnessToMip(0.06)).rgb * envMapIntensity;
    sky = mix(vec3(dot(sky, vec3(0.2126, 0.7152, 0.0722))), sky, 0.45); // through tinted, coated glass: greyer
#else
    vec3 sky = rl_sky(r);
#endif
    outgoingLight = mix(outgoingLight, rlRefl * sky, coat) + rlEmit * coat * uNight;
  }
  // roofs as flown: the photo, its own light and shadows
  outgoingLight = mix(outgoingLight, rlPhoto, rlRoof);
}
`,oa=e=>e===!0?`leaf`:e===!1?`off`:e;async function sa(e){try{let[n,r]=await Promise.all([fetch(t(e,`canopy.json`)),fetch(t(e,`canopy.png`))]);if(!n.ok||!r.ok)return null;let i=await n.json(),a=await createImageBitmap(await r.blob(),{colorSpaceConversion:`none`,premultiplyAlpha:`none`}),o=a.width,s=(typeof OffscreenCanvas<`u`?new OffscreenCanvas(o,o):Object.assign(document.createElement(`canvas`),{width:o,height:o})).getContext(`2d`);if(!s)return null;s.drawImage(a,0,0);let c=s.getImageData(0,0,o,o).data;a.close();let l=new Float32Array(o*o),u=new Float32Array(o*o),d=new Float32Array(o*o),f=i.encoding.top_unit,p=i.encoding.ground_unit,m=0;for(let e=0;e<o*o;e++)d[e]=c[e*4+2]*p,c[e*4]&&(l[e]=c[e*4]*f,u[e]=c[e*4+1]*f,m=Math.max(m,d[e]+l[e]));return{info:i,n:o,res:i.grid.res_m,top:l,base:u,ground:d,maxTop:m}}catch(e){return console.warn(`canopy:`,e),null}}function ca(e,t,n){let r=e.n*e.res/2,i=Math.floor((t+r)/e.res),a=Math.floor((n+r)/e.res);if(i<0||a<0||i>=e.n||a>=e.n)return null;let o=a*e.n+i;return{top:e.top[o],base:e.base[o],ground:e.ground[o]}}function la(e,t){let n=e=>Math.round(e*2)/2,r=e.n*e.res/2,i=[];for(let t=0;t<e.n;t++){let a=-1,o=``,s=0,c=0,l=n=>{a>=0&&i.push(-r+a*e.res,-r+n*e.res,-r+(t+.5)*e.res,s,c),a=-1,o=``};for(let r=0;r<e.n;r++){let i=t*e.n+r;if(!e.top[i]){l(r);continue}let u=n(e.ground[i]+e.base[i]),d=n(e.ground[i]+e.top[i]),f=`${u}|${d}`;f!==o&&(l(r),a=r,o=f,s=u,c=d)}l(e.n)}let a=i.length/5,o=new Ct(1,1,1),s=new he(o,t,Math.max(1,a));s.count=a;let c=new G,l=new H,u=new H,d=new en;for(let t=0;t<a;t++){let[n,r,a,o,f]=i.slice(t*5,t*5+5);l.set((n+r)/2,(o+f)/2,a),u.set(r-n,Math.max(.5,f-o),e.res),s.setMatrixAt(t,c.compose(l,d,u))}return s.instanceMatrix.needsUpdate=!0,s.frustumCulled=!1,s.matrixAutoUpdate=!1,s}var ua=class{w;z;constructor(e){this.w=0x75bcd15+e|0,this.z=987654321-e|0}random(e=1,t=0){this.z=36969*(this.z&65535)+(this.z>>16)|0,this.w=18e3*(this.w&65535)+(this.w>>16)|0;let n=((this.z<<16)+(this.w&65535)>>>0)/4294967296;return(e-t)*n+t}},da=new H(0,1,0),fa=new H(1,0,0);function pa(e){let t=new ua(e.seed),n=[],r=[],i=[],a=[],o=[],s=[],c=[{origin:new H,orientation:new _,length:e.length[0],radius:e.radius[0],level:0,sections:e.sections[0],segments:e.segments[0]}],l=new en().setFromUnitVectors(da,da),u=(n,r)=>{let i=e.leaves.size*(1+t.random(e.leaves.sizeVariance,-e.leaves.sizeVariance)),c=e=>{let t=a.length/3;for(let[t,o]of[[-i/2,i],[-i/2,0],[i/2,0],[i/2,i]]){let i=new H(t,o,0).applyEuler(new _(0,e,0)).applyEuler(r).add(n);a.push(i.x,i.y,i.z)}o.push(0,1,0,0,1,0,1,1),s.push(t,t+1,t+2,t,t+2,t+3)};c(0),e.leaves.double&&c(Math.PI/2)},d=(e,t)=>{let n=Math.floor(t*(e.length-1)),r=e[n],i=e[Math.min(n+1,e.length-1)],a=(t-n/(e.length-1))*(e.length-1),o=new H().lerpVectors(r.origin,i.origin,a),s=new en().setFromEuler(r.orientation),c=new en().setFromEuler(i.orientation);return{origin:o,orientation:new _().setFromQuaternion(c.slerp(s,a)),radius:(1-a)*r.radius+a*i.radius}},f=(e,t,n)=>{let r=new en().setFromAxisAngle(fa,t*Math.PI/180),i=new en().setFromAxisAngle(da,n),a=new en().setFromEuler(e);return new _().setFromQuaternion(a.multiply(i.multiply(r)))};for(;c.length;){let a=c.shift(),o=n.length/3,s=a.orientation.clone(),p=a.origin.clone(),m=a.length/a.sections/(e.type===`deciduous`?e.levels-1:1),h=[];for(let i=0;i<=a.sections;i++){let o=a.radius;i===a.sections&&a.level===e.levels?o=.001:e.type===`deciduous`?o*=1-e.taper[a.level]*(i/a.sections):o*=1-i/a.sections;for(let e=0;e<=a.segments;e++){let t=2*Math.PI*(e%a.segments)/a.segments,i=new H(Math.cos(t),0,Math.sin(t)).applyEuler(s),c=i.clone().multiplyScalar(o).add(p);n.push(c.x,c.y,c.z),r.push(i.x,i.y,i.z)}h.push({origin:p.clone(),orientation:s.clone(),radius:o}),p.add(new H(0,m,0).applyEuler(s));let c=Math.max(1,1/Math.sqrt(Math.max(o,.001)))*e.gnarliness[a.level];s.x+=t.random(c,-c),s.z+=t.random(c,-c);let u=new en().setFromEuler(s);u.multiply(new en().setFromAxisAngle(da,e.twist[a.level])),u.rotateTowards(l,e.force/Math.max(o,.001)),s.setFromQuaternion(u)}let g=a.segments+1;for(let e=0;e<a.sections;e++)for(let t=0;t<a.segments;t++){let n=o+e*g+t,r=n+1;i.push(n,n+g,r,r,n+g,r+g)}if(e.type===`deciduous`){let t=h[h.length-1];a.level<e.levels?c.push({origin:t.origin,orientation:t.orientation,length:e.length[a.level+1],radius:t.radius,level:a.level+1,sections:a.sections,segments:a.segments}):u(t.origin,t.orientation)}if(a.level===e.levels){let n=t.random();for(let r=0;r<e.leaves.count;r++){let i=d(h,t.random(1,e.leaves.start));u(i.origin,f(i.orientation,e.leaves.angle,2*Math.PI*(n+r/e.leaves.count)))}}else if(a.level<e.levels){let n=a.level+1,r=t.random(),i=e.children[a.level];for(let a=0;a<i;a++){let o=t.random(1,e.start[n]),s=d(h,o);c.push({origin:s.origin,orientation:f(s.orientation,e.angle[n],2*Math.PI*(r+a/i)),length:e.length[n]*(e.type===`evergreen`?1-o:1),radius:e.radius[n]*s.radius,level:n,sections:e.sections[n],segments:e.segments[n]})}}}let p=new ot;p.setAttribute(`position`,new se(n,3)),p.setAttribute(`normal`,new se(r,3)),p.setIndex(i);let m=new ot;return m.setAttribute(`position`,new se(a,3)),m.setAttribute(`uv`,new se(o,2)),m.setIndex(s),{branches:p,leaves:m}}var ma=[`broad`,`fine`,`upright`,`conifer`];function ha(e){let t=(e??``).toLowerCase();return/pine|spruce|fir\b|hemlock|cedar|juniper|arborvitae|yew/.test(t)?`conifer`:/pear|ginkgo|hornbeam|columnar|fastigiat|cypress|sweetgum|tulip/.test(t)?`upright`:/honeylocust|honey locust|pagoda|locust|zelkova|cherry|crape|redbud|serviceberry|dogwood/.test(t)?`fine`:`broad`}var Q=(...e)=>e,ga=`
#ifdef USE_MAP
{
  vec2 tx = vMapUv * 256.0;
  float lod = max(0.0, 0.5 * log2(max(dot(dFdx(tx), dFdx(tx)), dot(dFdy(tx), dFdy(tx)))));
  diffuseColor.a *= 1.0 + 0.33 * lod;
  diffuseColor.a = clamp((diffuseColor.a - 0.45) / max(fwidth(diffuseColor.a), 1e-4) + 0.5, 0.0, 1.0);
  if (diffuseColor.a < 0.02) discard;
}
#endif
`,_a=[.18,.4,.62];function va(e,t,n,r){let i={seed:n,type:`deciduous`,levels:3,angle:Q(0,46,60,55),children:Q(7,4,3),force:.02,gnarliness:Q(.03,.2,.18,.09),length:Q(40,26,10,5),radius:Q(1.6,.62,.7,.7),sections:Q(6,4,2,1),segments:Q(6,4,3,3),start:Q(0,.3,.3,0),taper:Q(.7,.7,.7,.7),twist:Q(.09,-.07,0,0),leaves:{angle:50,count:5,start:.15,size:4.4,sizeVariance:.35,double:!0}};return e===`fine`?(Object.assign(i,{children:Q(6,4,3),angle:Q(0,52,58,50),length:Q(36,28,11,5),force:0}),i.leaves={...i.leaves,size:3.6,count:5}):e===`upright`?(Object.assign(i,{children:Q(8,4,3),angle:Q(0,24,40,45),length:Q(46,22,8,4),force:.06,start:Q(0,.2,.25,0)}),i.leaves={...i.leaves,size:3.8,count:5,angle:35}):e===`conifer`&&(Object.assign(i,{type:`evergreen`,levels:1,children:Q(38),angle:Q(0,105),length:Q(48,16),radius:Q(1.3,.4),sections:Q(10,3),segments:Q(6,3),start:Q(0,.22),force:-.02,gnarliness:Q(0,.05)}),i.leaves={angle:40,count:9,start:.1,size:5.5,sizeVariance:.3,double:!0}),i.start=[...i.start],i.start[1]=e===`conifer`?r*.6:r,t&&(i.type===`deciduous`?(i.levels=2,i.children=Q(6,0),i.sections=Q(4,2,2),i.segments=Q(4,3,3),i.leaves={...i.leaves,count:4,size:i.leaves.size*3.2,start:0}):(i.children=Q(12),i.sections=Q(5,2),i.segments=Q(4,3),i.leaves={...i.leaves,count:3,size:i.leaves.size*2.2})),i}function ya(e,t,n){let{branches:r,leaves:i}=pa(va(e,t,e===`broad`?36330:e===`fine`?4127:e===`upright`?9071:5513,n));i.computeBoundingBox(),r.computeBoundingBox();let a=i.boundingBox,o=Math.max(a.max.y,r.boundingBox.max.y),s=Math.max(Math.abs(a.min.x),Math.abs(a.max.x),Math.abs(a.min.z),Math.abs(a.max.z))*.85,c=new G().makeScale(1/s,1/o,1/s);r.applyMatrix4(c),i.applyMatrix4(c);let l=i.attributes.position.array,u=(a.min.y+a.max.y)/2/o,d=Math.max(.15,(a.max.y-a.min.y)/o/2),f=new Float32Array(l.length),p=new H;for(let e=0;e<l.length;e+=12){let t=0,n=0,r=0;for(let i=0;i<4;i++)t+=l[e+i*3]/4,n+=l[e+i*3+1]/4,r+=l[e+i*3+2]/4;p.set(t,(n-u)/d*.8+.25,r).normalize();for(let t=0;t<4;t++)f.set([p.x,p.y,p.z],e+t*3)}i.setAttribute(`normal`,new lt(f,3)),i.computeBoundingSphere(),r.computeBoundingSphere();let m=[];for(let e=1;e<l.length;e+=12)m.push(l[e]);return m.sort((e,t)=>e-t),{branches:r,leaves:i,base:m[Math.floor(m.length*.1)]??.3}}function ba(){let e=document.createElement(`canvas`);e.width=e.height=256;let t=e.getContext(`2d`),n=7,r=()=>(n=n*16807%0x7fffffff)/0x7fffffff;t.strokeStyle=`rgb(70,55,40)`,t.lineWidth=3,t.beginPath(),t.moveTo(128,256),t.quadraticCurveTo(115.2,140.8,133.12,30.72),t.stroke();for(let e=0;e<26;e++){let e=r(),n=256*(.5+(r()-.5)*.5*(1-e*.4)),i=256*(.95-e*.85),a=(r()-.5)*2.6+(n<128?-.6:.6),o=256*(.16+r()*.08),s=o*(.38+r()*.15),c=.8+r()*.4,l=Math.round(93*c+r()*12),u=Math.round(122*c+r()*14),d=Math.round(69*c);t.save(),t.translate(n,i),t.rotate(a);let f=t.createLinearGradient(-s,0,s,0);f.addColorStop(0,`rgb(${Math.round(l*.8)},${Math.round(u*.8)},${Math.round(d*.8)})`),f.addColorStop(.5,`rgb(${l},${u},${d})`),f.addColorStop(1,`rgb(${Math.round(l*.9)},${Math.round(u*.92)},${Math.round(d*.9)})`),t.fillStyle=f,t.beginPath(),t.moveTo(0,0),t.bezierCurveTo(s,-o*.25,s*.7,-o*.85,0,-o),t.bezierCurveTo(-s*.7,-o*.85,-s,-o*.25,0,0),t.fill(),t.strokeStyle=`rgba(30,45,20,0.35)`,t.lineWidth=1,t.beginPath(),t.moveTo(0,0),t.lineTo(0,-o*.9),t.stroke(),t.restore()}let a=new Be(e);return a.colorSpace=i,a.generateMipmaps=!0,a.minFilter=je,a.anisotropy=4,a}function xa(e,t,n=null){let r=new Map;for(let t of e){let e=t.geometry.attributes.featureId?.array;if(!e||!t.isMesh)continue;let n=t.geometry.attributes.position.array,i=/trunk|bark/i.test((t.userData.axonDraw??t.material).name??``);for(let t=0;t<e.length;t++){let a=Math.round(e[t]),o=r.get(a);o||r.set(a,o={x0:1/0,x1:-1/0,z0:1/0,z1:-1/0,top:-1/0,base:1/0});let s=n[t*3],c=n[t*3+1],l=n[t*3+2];c>o.top&&(o.top=c),i?c<o.base&&(o.base=c):(s<o.x0&&(o.x0=s),s>o.x1&&(o.x1=s),l<o.z0&&(o.z0=l),l>o.z1&&(o.z1=l))}}let i=[];for(let[e,a]of[...r].sort((e,t)=>e[0]-t[0])){if(!Number.isFinite(a.x0))continue;let r=Number.isFinite(a.base)?a.base:a.top-10,o=Math.max(2,a.top-r),s=Math.max(1,Math.min(o*.75,Math.max(a.x1-a.x0,a.z1-a.z0)/2)),c=null;if(n){let e=(a.x0+a.x1)/2,t=(a.z0+a.z1)/2,r=n.res,i=0;for(let a=-s;a<=s;a+=r)for(let o=-s;o<=s;o+=r)o*o+a*a<=s*s&&(i=Math.max(i,ca(n,e+o,t+a)?.top??0));if(i>2&&Math.abs(i-o)<.5*o){o=i;let a=1.6*s,l=0;for(let o=-a;o<=a;o+=r)for(let s=-a;s<=a;s+=r)s*s+o*o<=a*a&&(ca(n,e+s,t+o)?.top??0)>.5*i&&l++;l>0&&(s=Math.min(s,Math.max(.7*s,Math.sqrt(l*r*r/Math.PI))));let u=[];for(let a=-s;a<=s;a+=r)for(let o=-s;o<=s;o+=r){let r=o*o+a*a<=s*s?ca(n,e+o,t+a):null;r&&r.top>.5*i&&r.base>0&&u.push(r.base)}u.length&&(c=Math.min(.75,u.sort((e,t)=>e-t)[u.length>>1]/o))}}let l=Math.sin(e*12.9898+1.7)*43758.5453%1;i.push({x:(a.x0+a.x1)/2,z:(a.z0+a.z1)/2,y0:r,h:o,r:s,form:ha(t(e)),tint:Math.abs(l),base:c})}return i}var Sa=class{spots;group=new z;materials=[];sets={};frustum=new mt;m4=new G;pad=new te;variant;drawn=-1;key=``;matrices;spheres;colors;constructor(e,t,n){this.spots=e,this.group.name=`real-trees`;let r=ba(),i=new qe({map:r,color:`#ffffff`,roughness:.92,metalness:0,side:2,alphaTest:.45});i.onBeforeCompile=e=>{Rr(e,t,!1),e.fragmentShader=e.fragmentShader.replace(`#include <aomap_fragment>`,`reflectedLight.directSpecular *= 0.15;
reflectedLight.indirectSpecular *= 0.1;
#include <aomap_fragment>`).replace(`#include <alphatest_fragment>`,ga).replace(`#include <normal_fragment_begin>`,`#include <normal_fragment_begin>
normal = normalize(vNormal);`).replace(`#include <lights_fragment_end>`,`#include <lights_fragment_end>
reflectedLight.directDiffuse *= 1.25;`)},i.customProgramCacheKey=()=>`axon-real-leaves`;let a=new kt({map:r,alphaTest:.45,side:2});a.onBeforeCompile=e=>{Rr(e,t,!1),e.fragmentShader=e.fragmentShader.replace(`#include <alphatest_fragment>`,ga)},a.customProgramCacheKey=()=>`axon-real-leaves-depth`;let o=new qe({color:`#56493e`,roughness:.92,metalness:0});o.onBeforeCompile=e=>Rr(e,t,!1),o.customProgramCacheKey=()=>`axon-real-bark`;let s=new kt;s.onBeforeCompile=e=>Rr(e,t,!1),s.customProgramCacheKey=()=>`axon-real-bark-depth`;for(let e of[i,o])e.userData.clip=n,e.clippingPlanes=[],e.clipShadows=!0;this.materials.push(i,o);let c={},l={};for(let t of ma)for(let n of[!1,!0])_a.forEach((r,i)=>{if(!e.some(e=>e.form===t))return;let a=ya(t,n,r);l[`${t}|${i}|${n}`]=a,n||((c[t]??=[])[i]=a.base)});this.variant=e.map(e=>{if(e.base==null)return 1;let t=c[e.form],n=1;return t.forEach((r,i)=>Math.abs(r-e.base)<Math.abs(t[n]-e.base)&&(n=i)),n});let u={};e.forEach((e,t)=>u[`${e.form}|${this.variant[t]}`]=(u[`${e.form}|${this.variant[t]}`]??0)+1);for(let e of ma)for(let t=0;t<_a.length;t++){let n=u[`${e}|${t}`];if(n)for(let r of[!1,!0]){let c=l[`${e}|${t}|${r}`],u=new he(c.leaves,i,n),d=new he(c.branches,o,n);u.customDepthMaterial=a,d.customDepthMaterial=s;for(let e of[u,d])e.castShadow=e.receiveShadow=!0,e.frustumCulled=!1,e.count=0,this.group.add(e);u.instanceColor=new b(new Float32Array(n*3),3),this.sets[`${e}|${t}|${r}`]={leaves:u,branches:d,trees:[]}}}let d=new en;this.matrices=e.map((e,t)=>(d.setFromAxisAngle(new H(0,1,0),t*2.399963%(2*Math.PI)),new G().compose(new H(e.x,e.y0,e.z),d,new H(e.r,e.h,e.r)))),this.spheres=e.map(e=>new te(new H(e.x,e.y0+e.h/2,e.z),Math.hypot(e.r,e.h/2))),this.colors=e.map(e=>{let t=e.tint*7.31%1,n=.9+.3*(e.tint*3.17%1);return new U((1.02+.18*t)*n,n,(.85-.15*t)*n)})}update(e,t,n,r){t.updateWorldMatrix(!0,!1);let i=n*14<70,a=`${e.matrixWorldInverse.elements.map(e=>e.toFixed(3)).join()}|${e.projectionMatrix.elements.map(e=>e.toFixed(4)).join()}|${t.matrixWorld.elements[13].toFixed(2)}|${i}|${r.toFixed(3)}`;if(a===this.key)return!1;this.key=a,this.m4.multiplyMatrices(e.projectionMatrix,e.matrixWorldInverse).multiply(t.matrixWorld),this.frustum.setFromProjectionMatrix(this.m4);for(let e of Object.values(this.sets))e.trees.length=0;this.spots.forEach((e,t)=>{this.pad.copy(this.spheres[t]),this.pad.radius+=4+e.h*.8,this.frustum.intersectsSphere(this.pad)&&this.sets[`${e.form}|${this.variant[t]}|${i}`].trees.push(t)});let o=+!!i;for(let e of Object.values(this.sets))for(let t of e.trees)o=(o*31+t+1)%0x7fffffff;if(o===this.drawn)return!1;this.drawn=o;for(let e of Object.values(this.sets))e.trees.forEach((t,n)=>{e.leaves.setMatrixAt(n,this.matrices[t]),e.branches.setMatrixAt(n,this.matrices[t]),e.leaves.setColorAt(n,this.colors[t])}),e.leaves.count=e.branches.count=e.trees.length,e.leaves.instanceMatrix.needsUpdate=e.branches.instanceMatrix.needsUpdate=!0,e.leaves.instanceColor&&(e.leaves.instanceColor.needsUpdate=!0);return!0}setMode(e,t){let n=`${e}|${t}`;if(n===this.mode)return!1;this.mode=n;for(let n of Object.values(this.sets))n.leaves.visible=e,n.leaves.castShadow=n.branches.castShadow=t;return!0}mode=``;triangles(){let e=0;for(let t of Object.values(this.sets))e+=t.trees.length*((t.leaves.geometry.index.count+t.branches.geometry.index.count)/3);return e}},Ca=()=>new He({visible:!1}),wa=.92,Ta=.06,Ea=.08,Da=2.5,Oa=6;function ka(e,t){let n=Tt.degToRad(e),r=Tt.degToRad(t);return new H(Math.sin(n)*Math.cos(r),Math.sin(r),-Math.cos(n)*Math.cos(r))}var Aa=new WeakMap;function ja(e,t){let n=Aa.get(e);return n||(n=Ma(e,t),n.catch(()=>Aa.delete(e)),Aa.set(e,n)),n}async function Ma(e,n){let r=e.ref,i=r.info.real;if(!i?.photo)return null;let a=Math.min(8,n.capabilities.getMaxAnisotropy()),o=(e,t)=>e.catch(e=>(console.warn(`real look: no ${t}:`,e),null)),s=i.textures??{},[c,l,u,d,f,p]=await Promise.all([qi(t(r,i.photo),!0),i.facades?fetch(t(r,i.facades)).then(e=>e.ok?e.json():null).then(e=>e?.buildings??[]).catch(()=>[]):Promise.resolve([]),s.brick?o(Ji(t(r,s.brick.file),a),`brick texture`):Promise.resolve(null),s.stone?o(Ji(t(r,s.stone.file),a),`stone texture`):Promise.resolve(null),s.concrete?o(Ji(t(r,s.concrete.file),a),`concrete texture`):Promise.resolve(null),sa(r)]);c.anisotropy=a,c.wrapS=c.wrapT=cn;let m=Math.max(1,e.buildings.length),h=new Float32Array(m),g=new Float32Array(m).fill(1.75);e.buildings.forEach((e,t)=>h[t]=e.ground_m??0),l.forEach((e,t)=>t<m&&(g[t]=e.bay||1.75));let _=i.bounds_local,v=Yi(),y=i.tiles?new $i(r.base,i.tiles,_,i.px??4096,Yi([0,0,0,255]),a):null,b=y?.slots,x=ka(i.sun.azimuth_deg,i.sun.elevation_deg),C=i.lift?.2126*i.lift.ratio[0]+.7152*i.lift.ratio[1]+.0722*i.lift.ratio[2]:3,w=1/Math.max(.2,C-1),T=wa*Math.PI/(Math.max(.05,x.y)*(1+w)),E=T*Math.max(.05,x.y),D=E*w,O=new Ki(n,x,D),k=new ta(Math.max(...i.bounds_local.map(Math.abs)),e.top),A={uPhoto:{value:c},uPhotoBounds:{value:new S(_[0],_[1],_[2],_[3])},uTile0:b?b[0].tex:{value:v},uTile1:b?b[1].tex:{value:v},uTile2:b?b[2].tex:{value:v},uTile3:b?b[3].tex:{value:v},uTileSlot:{value:b?b.map(e=>e.slot):[0,1,2,3].map(()=>new S(-1,-1,0,0))},uTileGrid:{value:i.tiles?.grid??1},uLiftMask:{value:Yi([0,0,0,255])},uLiftR:{value:new H(...i.lift?.ratio??[1,1,1])},uLiftH:{value:new H(...i.lift?.haze??[0,0,0])},uLive:{value:0},uAlbedoK:{value:wa*Math.PI/(E+D)},uSky:{value:1},uSunW:{value:x.clone()},uDay:{value:1},uNight:{value:0},uBounce:{value:Ta*E},uFacade:{value:Na(l,m)},uTint:{value:0},uDetBrick:{value:u??v},uDetStone:{value:d??v},uDetConcrete:{value:f??v},uDetScale:{value:new H(1/(s.brick?.size_m??2),1/(s.stone?.size_m??2),1/(s.concrete?.size_m??2))},uDetailOn:{value:u&&d&&f?1:0},uTreeShade:{value:k.target.depthTexture},uTreeShadeM:{value:k.matrix},uTreeShadeOn:{value:0}},j=null,M=()=>{!j&&i.lift?.mask&&(j=qi(t(r,i.lift.mask),!1).then(e=>{e.wrapS=e.wrapT=cn,A.uLiftMask.value=e}).catch(e=>console.warn(`real look: no lift mask:`,e)))},N=[];for(let t of e.features){let n=await Pa(t.geometry,h,g),r=t.userData.axonDraw??t.material,i=Ra(e.feature,A,r.clippingPlanes??[]);N.push({mesh:t,geometry:n,material:i})}let ee=new WeakMap,P=e=>{if(!ee.has(e)){let t=e.material,n=!e.isMesh||Array.isArray(e.material)||/ground-side/i.test(e.name)||/ground-side/i.test(t.name??``);ee.set(e,n?null:Ba(A,!e.geometry.attributes.normal))}return ee.get(e)??null},F=new WeakMap,te=e=>{if(!F.has(e)){let t=e.isMesh&&!Array.isArray(e.material)&&e.geometry.attributes.featureId;F.set(e,t?{material:I,depth:null}:null)}return F.get(e)??null},I=Ca(),L=null,R=t=>{let n=t.filter(e=>e.isMesh&&e.geometry.attributes.featureId);if(L||!n.length)return L;let r=n[0].userData.axonDraw??n[0].material;return L=new Sa(xa(n,t=>e.trees[t]?.species,p),e.instance,r.clippingPlanes??[]),L},z={};for(let e of l)z[e.style]=(z[e.style]??0)+1;return{info:i,photo:c,uniforms:A,buildings:N,groundMaterial:P,treeMaterial:te,realTrees:R,sunDir:x,env:O.env,sky:O,treeShade:k,sunI:T,eFull:E+D,tiles:y,needLift:M,styles:z}}function Na(e,t){let n=new Float32Array(24*t),r=new U;for(let i=0;i<t;i++){let t=e[i],a=i*Oa*4;if(!t)n.set([3.5,4,0,0,.3,0,0,1e3,3,0,0,0],a),r.set(`#c7c2b8`),n.set([r.r,r.g,r.b,1,r.r,r.g,r.b,1,r.r,r.g,r.b,1],a+12);else{n.set([t.fh,t.gfh,t.ww,t.wh,t.sill,t.shop,t.seed,t.bay,t.id,i*.6180339%1,t.cornice,0],a);for(let[e,i]of[[3,t.wall],[4,t.frame],[5,t.glass]])r.set(i),n.set([r.r,r.g,r.b,1],a+e*4)}}let i=new ve(n,Oa,t,g,_t);return i.minFilter=i.magFilter=Jt,i.generateMipmaps=!1,i.needsUpdate=!0,i}async function Pa(e,t,n){let r=performance.now(),i=async()=>{performance.now()-r<8||(await new Promise(e=>setTimeout(e,0)),r=performance.now())},a=e.attributes.position.array,o=e.attributes.featureId.array,s=e.index?e.index.array:null,c=(s?s.length:a.length/3)/3,l=t.length,u=(e,t)=>s?s[e*3+t]:e*3+t,d=new Int32Array(c),f=new Int32Array(c),p=new Map,m=[];for(let e=0;e<c;e++){e&2047||await i();let t=u(e,0),n=u(e,1),r=u(e,2),s=Math.round(o[t]),c=Math.round(o[n]),h=Math.round(o[r]),g=Math.min(l-1,Math.max(0,c===h&&s!==c?c:s));d[e]=g;let _=a[t*3],v=a[t*3+1],y=a[t*3+2],b=a[n*3]-_,x=a[n*3+1]-v,S=a[n*3+2]-y,C=a[r*3]-_,w=a[r*3+1]-v,T=a[r*3+2]-y,E=x*T-S*w,D=S*C-b*T,O=b*w-x*C,k=D/(Math.hypot(E,D,O)||1);if(k>=.4){f[e]=-1;continue}if(k<=-.4){f[e]=-2;continue}let A=Math.hypot(E,O)||1,j=E/A,M=O/A,N=Math.round(Math.atan2(M,j)*180/Math.PI/3),ee=Math.round((_*j+y*M)/.4),P=(g*128+(N+64))*2**21+(ee+2**20),F=p.get(P);F===void 0&&(F=m.length/2,p.set(P,F),m.push(-M,j)),f[e]=F}let h=m.length/2,g=new Float32Array(h).fill(1/0),_=new Float32Array(h).fill(-1/0),v=new Float32Array(h).fill(1/0),y=new Float32Array(h).fill(-1/0);for(let e=0;e<c;e++){e&2047||await i();let n=f[e];if(n<0)continue;let r=t[d[e]];for(let t=0;t<3;t++){let i=u(e,t),o=a[i*3]*m[n*2]+a[i*3+2]*m[n*2+1],s=a[i*3+1]-r;o<g[n]&&(g[n]=o),o>_[n]&&(_[n]=o),s<v[n]&&(v[n]=s),s>y[n]&&(y[n]=s)}}let b=new Float32Array(h),x=new Float32Array(h),S=new Int32Array(h);for(let e=0;e<c;e++)f[e]>=0&&(S[f[e]]=d[e]);for(let e=0;e<h;e++){let t=n[S[e]],r=_[e]-g[e],i=Math.floor(r/t);b[e]=i*t,x[e]=(r-i*t)/2}let C=h+2*l,w=e=>f[e]>=0?f[e]:h+2*d[e]+(f[e]===-1?0:1),T=new Map,E=new Uint32Array(c*3),D=0;for(let e=0;e<c;e++){e&2047||await i();let t=w(e);for(let n=0;n<3;n++){let r=u(e,n)*C+t,i=T.get(r);i===void 0&&(i=D++,T.set(r,i)),E[e*3+n]=i}}let O=new Float32Array(D*3),k=new Float32Array(D),A=new Float32Array(D*4),j=new Float32Array(D*2);for(let e=0;e<c;e++){e&2047||await i();let n=f[e],r=d[e],o=t[r];for(let t=0;t<3;t++){let i=E[e*3+t],s=u(e,t),c=a[s*3],l=a[s*3+1],d=a[s*3+2];O[i*3]=c,O[i*3+1]=l,O[i*3+2]=d,k[i]=r,n>=0?(A[i*4]=c*m[n*2]+d*m[n*2+1]-g[n]-x[n],A[i*4+1]=l-o,A[i*4+2]=b[n],A[i*4+3]=y[n],j[i*2]=v[n],j[i*2+1]=1):(A[i*4+1]=l-o,j[i*2+1]=n===-1?0:2)}}let M=new ot;return M.setAttribute(`position`,new lt(O,3)),M.setAttribute(`featureId`,new lt(k,1)),M.setAttribute(`facadeA`,new lt(A,4)),M.setAttribute(`facadeB`,new lt(j,2)),M.setIndex(new lt(E,1)),M.computeBoundingBox(),M.computeBoundingSphere(),M}var Fa=`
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
`,Ia=`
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
`,La=`
#include <normal_fragment_maps>
if (rlNOn > 0.0) normal = normalize(mix(normal, normalize((viewMatrix * vec4(rlN, 0.0)).xyz), rlNOn));
`;function Ra(e,t,n){let r=new qe({color:`#ffffff`,roughness:.8,metalness:0,flatShading:!0});return r.userData.clip=n,r.clippingPlanes=[],r.clipShadows=!0,r.onBeforeCompile=n=>{Lr(n,e,`real`),Object.assign(n.uniforms,t),n.vertexShader=n.vertexShader.replace(`#include <common>`,`#include <common>
attribute vec4 facadeA;
attribute vec2 facadeB;
varying vec4 vFA;
varying vec2 vFB;
varying vec2 vXZ;
varying vec3 vWP;
flat varying int vFidR;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
vFA = facadeA; vFB = facadeB; vXZ = transformed.xz; vWP = transformed; vFidR = int(featureId + 0.5);`),n.fragmentShader=n.fragmentShader.replace(`#include <common>`,`#include <common>\n${na}\n${ra}\n${Fa}\n${Ia}`).replace(`#include <color_fragment>`,`#include <color_fragment>\n${ia}`).replace(`#include <roughnessmap_fragment>`,`#include <roughnessmap_fragment>
roughnessFactor = rlRough;`).replace(`#include <normal_fragment_maps>`,La).replace(`#include <emissivemap_fragment>`,`#include <emissivemap_fragment>
totalEmissiveRadiance += rlEmit;`).replace(`#include <lights_fragment_maps>`,`#include <lights_fragment_maps>\niblIrradiance = iblIrradiance * rlVis * vec3(1.05, 1.0, 0.9) + rlBounce * uBounce * (vec3(1.0, 0.95, 0.88) + ${Da.toFixed(2)} * max(0.0, -dot(normalize(rlGN.xz + 1e-5), normalize(uSunW.xz + 1e-5))) * vec3(1.0, 0.93, 0.84));\nradiance *= rlVis;`).replace(`#include <lights_fragment_end>`,`#include <lights_fragment_end>\nreflectedLight.directDiffuse *= 1.0 + ${Ea.toFixed(3)} * step(0.01, rlBounce) * (1.0 - rlRoof);`).replace(`#include <opaque_fragment>`,`${aa}\n#include <opaque_fragment>`)},r.customProgramCacheKey=()=>`axon-real-building`,r}function za(e,t){let n=e.userData.clip;n&&(e.clippingPlanes?.length??0)>0!==t&&(e.clippingPlanes=t?n:[],e.needsUpdate=!0)}function Ba(e,t){let n=new qe({color:`#ffffff`,roughness:.95,metalness:0,flatShading:t});return n.onBeforeCompile=t=>{Object.assign(t.uniforms,e),t.vertexShader=t.vertexShader.replace(`#include <common>`,`#include <common>
varying vec3 vP;`).replace(`#include <begin_vertex>`,`#include <begin_vertex>
vP = transformed;`),t.fragmentShader=t.fragmentShader.replace(`#include <common>`,`#include <common>\n${na}\nvarying vec3 vP;\nfloat rlRoof = 0.0;\nvec3 rlPhoto = vec3(0.0);\nvec3 rlLamp = vec3(0.0);`).replace(`#include <color_fragment>`,`#include <color_fragment>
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
iblIrradiance *= 0.5 * vec3(1.05, 1.0, 0.9);
radiance *= 0.5;`).replace(`#include <emissivemap_fragment>`,`#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * rlLamp;`).replace(`#include <opaque_fragment>`,`outgoingLight = mix(outgoingLight, rlPhoto, rlRoof);
#include <opaque_fragment>`)},n.customProgramCacheKey=()=>`axon-real-photo`,n}var $=Ht(),Va=`#ffffff`;function Ha(e,t,n){return new R({uniforms:{uColor:{value:new U(e)},uOpacity:{value:t},uHatch:{value:+!!n}},vertexShader:`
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
      }`,transparent:!0,depthWrite:!1,side:2,polygonOffset:!0,polygonOffsetFactor:-2,polygonOffsetUnits:-4})}function Ua(){return new R({uniforms:{uShallow:{value:new U(o.shallow)},uDeep:{value:new U(o.deep)},uSky:{value:new U(`#eef4ff`)}},vertexShader:`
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
      }`,transparent:!0,depthWrite:!1,side:2})}function Wa(e,t){let n=[];for(let r of e)for(let e=0;e+5<r.length;e+=3)n.push(r[e],t??r[e+1],r[e+2],r[e+3],t??r[e+4],r[e+5]);return n}function Ga(e,t,n,r,i){let a=0,o=1,s=n-e,c=r-t;for(let[n,r]of[[-s,e+i],[s,i-e],[-c,t+i],[c,i-t]])if(n===0){if(r<0)return null}else{let e=r/n;if(n<0?a=Math.max(a,e):o=Math.min(o,e),a>o)return null}return[e+a*s,t+a*c,e+o*s,t+o*c]}function Ka(e,t,n,r=1){let i=new di;i.setPositions(e);let a=new Di(i,new ci({color:new U(t).getHex(),linewidth:n,transparent:r<1,opacity:r,depthWrite:!1}));return a.frustumCulled=!1,a}function qa(e){let t=(e.layers.find(e=>e.info.id===`ground`)?.meshes??[]).filter(e=>e.isMesh);return t.find(e=>/terrain/i.test(e.name))??t.sort((e,t)=>t.geometry.attributes.position.count-e.geometry.attributes.position.count)[0]??null}function Ja(e,t){let n=e.geometry.attributes.position,r=[[],[],[],[]],i=.05;for(let e=0;e<n.count;e++){let a=n.getX(e),o=n.getY(e),s=n.getZ(e);Math.abs(s+t)<i&&r[0].push([a,o]),Math.abs(a-t)<i&&r[1].push([s,o]),Math.abs(s-t)<i&&r[2].push([a,o]),Math.abs(a+t)<i&&r[3].push([s,o])}return r.map((e,n)=>{e.sort((e,t)=>e[0]-t[0]);let r=[];for(let[i,a]of e)n===0?r.push(i,a,-t):n===1?r.push(t,a,i):n===2?r.push(i,a,t):r.push(-t,a,i);return r})}function Ya(e,t){let n=t.frame.size_m/2,r=new z;r.name=`flood`,r.visible=!1;let i=new z,a=new z,s=new z;r.add(a,i,s);let c=[],l=n+t.frame.margin_m,u=new re([new V(-l,-l),new V(l,-l),new V(l,l),new V(-l,l)]);u.holes.push(new at([new V(-n,-n),new V(-n,n),new V(n,n),new V(n,-n)]));let d=new le(u);d.rotateX(Math.PI/2);let f=new He({color:Va,transparent:!0,opacity:.82,depthWrite:!1,side:2}),p=new W(d,f);p.position.y=-.06,p.renderOrder=1,a.add(p);let m=Ka([-l,0,-l,l,0,-l,l,0,-l,l,0,l,l,0,l,-l,0,l,-l,0,l,-l,0,-l],`#cfc9de`,1);m.renderOrder=2,a.add(m),c.push(d,f,m.geometry,m.material);for(let e of[...F].reverse()){let n=t.classes[e];if(!n)continue;let r=we[e];for(let[e,t]of[[n.outside,a],[n.inside,i]]){if(!e||!e.idx.length)continue;let n=new ot;n.setAttribute(`position`,new se(e.pos,3)),n.setIndex(e.idx);let i=Ha(r.fill,r.opacity,!!r.hatch),a=new W(n,i);a.renderOrder=2,a.frustumCulled=!1,t.add(a),c.push(n,i)}let o=(n.lines??[]).filter(e=>e.length>=3&&e[1]!==0),s=(n.lines??[]).filter(e=>e.length>=3&&e[1]===0);for(let[t,n]of[[o,i],[s,a]]){if(!t.length)continue;let i=Ka(Wa(t),r.line,e===`x02`?1.6:1.4,.9);i.renderOrder=3,n.add(i),c.push(i.geometry,i.material)}}let h=[];for(let e of t.bfe)for(let t=0;t+3<e.line.length;t+=2){let n=Ga(e.line[t],e.line[t+1],e.line[t+2],e.line[t+3],l);n&&h.push(n[0],.08,n[1],n[2],.08,n[3])}if(h.length){let e=Ka(h,`#0f2f6b`,1.5,.9);e.renderOrder=3,a.add(e),c.push(e.geometry,e.material)}let g=Ua(),_=qa(e),v=null,y=new Float32Array,b=new Float32Array;if(_){let e=_.geometry.attributes.position;v=new ot,v.setAttribute(`position`,e.clone()),_.geometry.index&&v.setIndex(_.geometry.index.clone()),y=new Float32Array(e.count),b=new Float32Array(e.count*2);for(let t=0;t<e.count;t++)y[t]=e.getY(t),b[2*t]=e.getX(t),b[2*t+1]=e.getZ(t);v.setAttribute(`aSurf`,new lt(new Float32Array(e.count).fill(-1e4),1)),c.push(v);let t=new W(v,g);t.frustumCulled=!1,t.renderOrder=4,t.raycast=()=>{},s.add(t)}c.push(g);let x=null,S=new Float32Array,C=new Float32Array;if(_){let e=Ja(_,n),t=[],r=[],i=[],a=[];for(let n of e){let e=n.length/3,o=t.length/3;for(let s=0;s<e;s++){let[e,c,l]=[n[3*s],n[3*s+1],n[3*s+2]];if(t.push(e,c,l,e,c,l),i.push(c),a.push(e,l),s>0){let e=o+2*(s-1),t=o+2*s;r.push(e,t,e+1,t,t+1,e+1)}}}if(r.length){let e=new ot;e.setAttribute(`position`,new se(t,3)),e.setIndex(r);let n=new He({color:new U(o.deep),transparent:!0,opacity:.55,depthWrite:!1,side:2});x=new W(e,n),x.frustumCulled=!1,x.renderOrder=4,s.add(x),S=new Float32Array(i),C=new Float32Array(a),c.push(e,n)}}let w=Ka([0,0,0,0,0,0],ln,2.4,.98);return w.renderOrder=6,w.visible=!1,r.add(w),c.push(w.material,{dispose:()=>w.geometry.dispose()}),{root:r,zones:i,map:a,water:s,waterMat:g,waterGeo:v,vertY:y,vertXZ:b,walls:x,wallBase:S,wallXZ:C,rings:w,ringsOn:!1,dispose:()=>c.forEach(e=>e.dispose())}}function Xa(e,t,n,r,i){let a=t.frame.ground_min_m,o=i.level-a,s=n&&r?Me(i,n,r).surf:null,c=(e,t,n)=>{if(!s||!r)return o;let i=De(r,e,t),c=i<0?NaN:s[i];return Number.isNaN(c)?n:Math.max(n-.5,c-a)};if(e.waterGeo){let t=e.waterGeo.attributes.aSurf,n=t.array;for(let t=0;t<n.length;t++)n[t]=c(e.vertXZ[2*t],e.vertXZ[2*t+1],e.vertY[t]);t.needsUpdate=!0}if(e.walls){let t=e.walls.geometry.attributes.position;for(let n=0;n<e.wallBase.length;n++)t.setY(2*n+1,Math.max(e.wallBase[n],c(e.wallXZ[2*n],e.wallXZ[2*n+1],e.wallBase[n])));t.needsUpdate=!0}}function Za({model:e}){let t=B(e=>e.tool),n=A(e=>e.data),r=e.layers.find(e=>e.info.id===`ground`)??e.layers[0];(0,K.useEffect)(()=>{A.getState().set({names:e.buildings})},[e]),(0,K.useEffect)(()=>{t===`flood`&&(x(e.ref.base),N(e.ref.base))},[t,e]);let i=(0,K.useMemo)(()=>n&&n.site===e.ref.info.site?Ya(e,n):null,[e,n]);(0,K.useEffect)(()=>{if(i)return r.group.add(i.root),()=>{r.group.remove(i.root),i.dispose()}},[i,r]),(0,K.useEffect)(()=>{if(!i||!n)return;let e=new Map(n.buildings.map(e=>[e.i,e])),t=``,r=()=>{let r=A.getState(),a=ke(r),o=(a?a.mode===`bathtub`||!r.hand||!r.grid?w(n,a.level):Se(a,r.hand,r.grid):[]).map(([e])=>e).sort((e,t)=>e-t),s=o.join(`,`);if(s===t)return;t=s;let c=[];for(let t of o){let n=e.get(t);n&&c.push(...Wa(n.ring))}if(i.ringsOn=c.length>0,!c.length)return;let l=new di;l.setPositions(c),i.rings.geometry.dispose(),i.rings.geometry=l};return r(),A.subscribe(r)},[i,n]);let a=(0,K.useRef)(``);(0,K.useEffect)(()=>{a.current=``},[i]);let[o,s]=(0,K.useState)(!1),[c,l]=(0,K.useState)(!1);Ue(()=>{if(!i||!n)return;let e=B.getState(),t=A.getState(),r=e.tool===`flood`&&e.mode===`model`&&e.modelIn>.5&&!e.real;if(i.root.visible=r,r!==o&&s(r),!r)return;i.zones.visible=t.zones;let u=t.zones&&e.explode<.05;i.map.visible=u,u!==c&&l(u);let d=ke(t);if(i.water.visible=t.water&&d!=null,!d)return;let f=Pt(d);f!==a.current&&(a.current=f,Xa(i,n,d.mode===`bathtub`?null:t.hand,d.mode===`bathtub`?null:t.grid,d)),i.rings.visible=i.ringsOn&&t.water});let u=(0,K.useMemo)(()=>{if(!n)return[];let e=n.frame.size_m/2+n.frame.margin_m,t=[],r=new Set;for(let i of n.bfe){let n=[];for(let t=0;t+3<i.line.length;t+=2){let r=Ga(i.line[t],i.line[t+1],i.line[t+2],i.line[t+3],e);r&&n.push([(r[0]+r[2])/2,(r[1]+r[3])/2])}if(!n.length)continue;let[a,o]=n[Math.floor(n.length/2)],s=`${i.elev_ft}-${Math.round(a/60)}-${Math.round(o/60)}`;r.has(s)||(r.add(s),t.push({key:s,at:[a,.5,o],text:`1% BFE ${(i.elev_m*pe).toFixed(1)} ft`}))}return t},[n]);return!i||!o||!c||!u.length?null:dt((0,$.jsx)($.Fragment,{children:u.map(e=>(0,$.jsx)(Dn,{position:e.at,center:!0,zIndexRange:[12,0],style:{pointerEvents:`none`},children:(0,$.jsx)(`span`,{style:{display:`inline-block`,padding:`1px 6px`,borderRadius:999,background:`rgb(255 255 255 / 0.9)`,boxShadow:`0 0 0 1px #bfdbfe`,color:`#1e3a8a`,font:`600 10.5px/1.5 'DM Sans', system-ui, sans-serif`,whiteSpace:`nowrap`},children:e.text})},e.key))}),i.root)}async function Qa(e){try{let n=await fetch(t(e,`solar.json`));if(!n.ok)return null;let r=await n.json();return Array.isArray(r.bins)&&r.bins.length?r:null}catch{return null}}function $a(){let e=[30,30,24,24,18,12,6],t=[],n=Math.PI/180;e.forEach((e,r)=>{let i=r*12*n,a=(r+1)*12*n,o=2*Math.PI/e*(Math.sin(a)-Math.sin(i)),s=r*12+6;for(let n=0;n<e;n++)t.push({az:n*360/e,el:s,w:o/Math.PI})}),t.push({az:0,el:90,w:2*Math.PI*(1-Math.sin(84*n))/Math.PI});let r=t.reduce((e,t)=>e+t.w*Math.sin(t.el*n),0);for(let e of t)e.w/=r;return t}var eo=[`Jan`,`Feb`,`Mar`,`Apr`,`May`,`Jun`,`Jul`,`Aug`,`Sep`,`Oct`,`Nov`,`Dec`],to=1024,no=2048,ro=4,io=2,ao=8,oo={ground:2,building:3},so=`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`,co=`
varying vec3 vW;
void main() {
  vec4 p = vec4(position, 1.0);
#ifdef USE_INSTANCING
  p = instanceMatrix * p;
#endif
  vec4 w = modelMatrix * p;
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,lo=`
uniform float uClass;
varying vec3 vW;
void main() {
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
  if (n.y < 0.0) n = -n;
  gl_FragColor = vec4(vW.y, n.x, n.z, uClass);
}`,uo=`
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
}`,fo=`
uniform sampler2D uHeight;
uniform float uSize;
varying vec2 vUv;
${uo}
void main() {
  vec4 h = texture2D(uHeight, vUv);
  if (h.a < 0.5) { gl_FragColor = vec4(0.0); return; }
  vec3 P = vec3((vUv.x - 0.5) * uSize, h.r, (0.5 - vUv.y) * uSize);
  vec3 n = vec3(h.g, sqrt(max(0.0, 1.0 - h.g * h.g - h.b * h.b)), h.b);
  float l = litAt(P, n);
  gl_FragColor = vec4(l, l * max(dot(n, uSunDir), 0.0), 0.0, 0.0);
}`,po=`
uniform sampler2D uHeight;
uniform float uSize;
uniform float uW;
uniform vec4 uMask;
varying vec2 vUv;
${uo}
void main() {
  vec4 h = texture2D(uHeight, vUv);
  if (h.a < 0.5) { gl_FragColor = vec4(0.0); return; }
  vec3 P = vec3((vUv.x - 0.5) * uSize, h.r, (0.5 - vUv.y) * uSize);
  vec3 n = vec3(h.g, sqrt(max(0.0, 1.0 - h.g * h.g - h.b * h.b)), h.b);
  gl_FragColor = uMask * (litAt(P, n) * max(dot(n, uSunDir), 0.0) * uW);
}`,mo=`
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
}`,ho=`
uniform vec3 uP;
uniform vec3 uN;
${uo}
void main() { gl_FragColor = vec4(litAt(uP, uN), 0.0, 0.0, 1.0); }`,go=`
uniform sampler2D uTex;
uniform vec2 uAt;
void main() { gl_FragColor = texture2D(uTex, uAt); }`;function _o(){let e=new ot;return e.setAttribute(`position`,new se([-1,-1,0,3,-1,0,-1,3,0],3)),e.setAttribute(`uv`,new se([0,0,2,0,0,2],2)),e}var vo=class{size;top;geo;canopy=null;solarData=null;settled;isSettled=!1;gl;scene=new pt;canopyScene=new pt;fallbackTrees=[];heightMats=[];depthMat=new He({colorWrite:!1,side:2});heightRT=null;sunRT;canopyRT;sunCam=new ct;sunVP=new G;sunAt=``;quadScene=new pt;quad;quadCam=new ct(-1,1,1,-1,0,1);accum;accumW;combineMat;point;sample;jobs=new Map;order=[];solarJobs=new Map;solarOrder=[];tasks=[];clear=new U;v=new H;disposed=!1;constructor(e,t){this.gl=e;let n=t.ref.info;this.size=n.size_m,this.geo=ye(n);let r=t.layers.find(e=>e.info.id===`trees`);this.top=Math.max(t.featureTop,r?.yMax??0,1)+5;for(let e of[oo.ground,oo.building])this.heightMats[e]=new R({vertexShader:co,fragmentShader:lo,uniforms:{uClass:{value:e}},side:2});let i=(e,t)=>{if(!e.isMesh||!e.geometry?.attributes.position)return;let n;if(e.isInstancedMesh){let t=e,r=new he(t.geometry,this.depthMat,t.count);r.instanceMatrix=t.instanceMatrix,n=r}else n=new W(e.geometry,t==null?this.depthMat:this.heightMats[t]);n.frustumCulled=!1,n.matrixAutoUpdate=!1,n.userData.cls=t,t==null?(this.canopyScene.add(n),this.fallbackTrees.push(n)):this.scene.add(n)};for(let e of t.features)i(e,oo.building);for(let e of t.layers.find(e=>e.info.id===`ground`)?.meshes??[])i(e,oo.ground);for(let e of r?.meshes??[])i(e,null);let a=()=>{let e=new Ft(no,no,{depthBuffer:!0,depthTexture:new d(no,no)});return e.texture.generateMipmaps=!1,e};this.sunRT=a(),this.canopyRT=a();let o=()=>({uSunDepth:{value:this.sunRT.depthTexture},uCanopyDepth:{value:this.canopyRT.depthTexture},uCanopyOn:{value:0},uCanopyT:{value:0},uSunVP:{value:this.sunVP},uSunDir:{value:new H(0,1,0)},uLift:{value:1},uBias:{value:0},uShadowTexel:{value:new V(1/no,1/no)}}),s={depthTest:!1,depthWrite:!1,blending:5,blendEquation:100,blendSrc:201,blendDst:201,blendEquationAlpha:100,blendSrcAlpha:201,blendDstAlpha:201};this.accum=new R({vertexShader:so,fragmentShader:fo,uniforms:{...o(),uHeight:{value:null},uSize:{value:this.size}},...s}),this.accumW=new R({vertexShader:so,fragmentShader:po,uniforms:{...o(),uHeight:{value:null},uSize:{value:this.size},uW:{value:0},uMask:{value:new S}},...s}),this.point=new R({vertexShader:so,fragmentShader:ho,uniforms:{...o(),uP:{value:new H},uN:{value:new H(0,1,0)}},depthTest:!1,depthWrite:!1}),this.combineMat=new R({vertexShader:so,fragmentShader:mo,uniforms:{uM0:{value:null},uM1:{value:null},uM2:{value:null},uSky:{value:null},uW0:{value:new S},uW1:{value:new S},uW2:{value:new S},uDhi:{value:0}},depthTest:!1,depthWrite:!1}),this.sample=new R({vertexShader:so,fragmentShader:go,uniforms:{uTex:{value:null},uAt:{value:new V}},depthTest:!1,depthWrite:!1}),this.quad=new W(_o(),this.accum),this.quad.frustumCulled=!1,this.quadScene.add(this.quad),this.settled=Promise.all([sa(t.ref).then(e=>{if(e&&!this.disposed){this.canopy=e;for(let e of this.fallbackTrees)this.canopyScene.remove(e);this.canopyScene.add(la(e,this.depthMat)),this.top=Math.max(this.top,e.maxTop+5),this.sunAt=``}}),Qa(t.ref).then(e=>{this.solarData=e})]).then(()=>{this.isSettled=!0})}treeSource(){return this.canopy?`canopy`:this.fallbackTrees.length?`crowns`:`none`}uvOf(e,t){let n=e/this.size+.5,r=.5-t/this.size;return n<-.00048828125||r<-.00048828125||n>1.00048828125||r>1.00048828125?null:[Math.min(1,Math.max(0,n)),Math.min(1,Math.max(0,r))]}draw(e,t,n,r){let i=this.gl,a=i.getRenderTarget(),o=i.autoClear,s=[i.shadowMap.autoUpdate,i.shadowMap.needsUpdate];i.getClearColor(this.clear);let c=i.getClearAlpha();i.shadowMap.autoUpdate=i.shadowMap.needsUpdate=!1,i.autoClear=!1,i.setRenderTarget(e),r&&(i.setClearColor(0,0),i.clear(!0,!0,!1)),i.render(t,n),i.setRenderTarget(a),i.setClearColor(this.clear,c),i.autoClear=o,[i.shadowMap.autoUpdate,i.shadowMap.needsUpdate]=s}clearTarget(e){let t=this.gl,n=t.getRenderTarget();t.getClearColor(this.clear);let r=t.getClearAlpha();t.setRenderTarget(e),t.setClearColor(0,0),t.clear(!0,!1,!1),t.setRenderTarget(n),t.setClearColor(this.clear,r)}height(){if(this.heightRT)return this.heightRT;let e=new Ft(to,to,{type:_t,format:g,minFilter:Jt,magFilter:Jt,depthBuffer:!0});e.texture.generateMipmaps=!1;let t=this.size,n=new ct(-t/2,t/2,t/2,-t/2,1,this.top+400);return n.position.set(0,this.top+200,0),n.up.set(0,0,-1),n.lookAt(0,0,0),n.updateMatrixWorld(),this.scene.overrideMaterial=null,this.draw(e,this.scene,n,!0),this.heightRT=e,e}sunDepth(e,t){let n=`${e.x.toFixed(6)},${e.y.toFixed(6)},${e.z.toFixed(6)},${t}`;if(n===this.sunAt)return;let r=this.sunAt.startsWith(`${e.x.toFixed(6)},${e.y.toFixed(6)},${e.z.toFixed(6)},`);this.sunAt=n;let i=this.size,a=this.top,o=this.sunCam;if(!r){let t=this.v.set(0,a/2,0);o.position.copy(t).addScaledVector(e,4e3),o.up.set(0,1,0),Math.abs(e.y)>.999&&o.up.set(0,0,-1),o.lookAt(t),o.updateMatrixWorld();let n=o.matrixWorldInverse,r=1/0,s=-1/0,c=1/0,l=-1/0,u=1/0,d=-1/0,f=new H;for(let e of[-i/2,i/2])for(let t of[-2,a])for(let a of[-i/2,i/2])f.set(e,t,a).applyMatrix4(n),r=Math.min(r,f.x),s=Math.max(s,f.x),c=Math.min(c,f.y),l=Math.max(l,f.y),u=Math.min(u,f.z),d=Math.max(d,f.z);o.left=r-2,o.right=s+2,o.bottom=c-2,o.top=l+2,o.near=Math.max(.1,-d-5),o.far=-u+5,o.updateProjectionMatrix(),this.sunVP.multiplyMatrices(o.projectionMatrix,o.matrixWorldInverse),this.scene.overrideMaterial=this.depthMat,this.draw(this.sunRT,this.scene,o,!0),this.scene.overrideMaterial=null}let s=(o.right-o.left)/no,c=(o.top-o.bottom)/no,l=t!==`off`&&this.canopyScene.children.length>0;for(let n of[this.accum,this.accumW,this.point]){let r=n.uniforms;r.uSunDir.value.copy(e),r.uLift.value=1.5*Math.max(s,c,.5),r.uBias.value=.15/(o.far-o.near),r.uCanopyOn.value=+!!l,r.uCanopyT.value=t===`bare`?Lt:0}l&&(this.canopyScene.overrideMaterial=this.depthMat,this.draw(this.canopyRT,this.canopyScene,o,!0),this.canopyScene.overrideMaterial=null)}hours(e,t,n=!1){if(!this.geo||this.disposed)return null;let i=oa(t),a=Ke(e,i),o=this.jobs.get(a);if(!o){let t=r(e,this.geo);if(!Number.isFinite(t.sunrise))return null;let s=Math.max(1,Math.round((t.sunset-t.sunrise)/15)),c=(t.sunset-t.sunrise)/s,l=[];for(let n=0;n<s;n++){let r=ae(f(e,t.sunrise+(n+.5)*c),this.geo.lat,this.geo.lon);r.el<=0||l.push(new H(...ft(r,this.geo)))}let u=new Ft(to,to,{type:ie,format:g,minFilter:Pe,magFilter:Pe,depthBuffer:!1});u.texture.generateMipmaps=!1;let d,p=new Promise(e=>d=e);o={key:a,date:e,trees:i,dirs:l,stepHours:c/60,dayLength:t.length,sunrise:t.sunrise,sunset:t.sunset,done:-1,rt:u,ready:!1,view:n,promise:p,resolve:d,used:performance.now()},this.jobs.set(a,o),this.order.push(a),this.evict(),jt.getState().report(a,0)}if(o.used=performance.now(),n||(o.view=!1),n&&!o.ready&&this.order[0]!==a){for(let e of this.order){let t=this.jobs.get(e);t&&e!==a&&t.view&&t.done<0&&(t.rt.dispose(),this.jobs.delete(e),jt.getState().report(e,null))}this.order=[a,...this.order.filter(e=>e!==a&&this.jobs.has(e))]}return o}evict(){if(this.jobs.size<=ao)return;let e=[...this.jobs.values()].filter(e=>e.ready).sort((e,t)=>e.used-t.used);for(;this.jobs.size>ao&&e.length;){let t=e.shift();t.rt.dispose(),this.jobs.delete(t.key),jt.getState().report(t.key,null)}}stepJob(e){if(e.done<0){this.clearTarget(e.rt),e.done=0;return}let t=e.dirs[e.done];this.sunDepth(t,e.trees),this.accum.uniforms.uHeight.value=this.height().texture,this.quad.material=this.accum,this.draw(e.rt,this.quadScene,this.quadCam,!1),e.done++}solar(e,t=!1){if(!this.geo||this.disposed||!this.solarData)return null;let n=oa(e),r=qt(n),i=this.solarJobs.get(r);if(!i){let e=this.geo,t=this.solarData,a=[];for(let[n,r,i,o]of t.bins)i>0&&o>0&&a.push({dir:new H(...ft({az:r,el:i},e)),w:o,month:n});for(let t of $a())a.push({dir:new H(...ft({az:t.az,el:t.el},e)),w:t.w,month:-1});let o=()=>{let e=new Ft(to,to,{type:ie,format:g,minFilter:Pe,magFilter:Pe,depthBuffer:!1});return e.texture.generateMipmaps=!1,e},s=new Ft(to,to,{type:_t,format:g,minFilter:Jt,magFilter:Jt,depthBuffer:!1});s.texture.generateMipmaps=!1;let c,l=new Promise(e=>c=e);i={key:r,trees:n,steps:a,done:-1,rts:[o(),o(),o(),o()],out:s,outKey:``,data:t,ready:!1,promise:l,resolve:c,used:performance.now()},this.solarJobs.set(r,i),this.solarOrder.push(r),jt.getState().report(r,0);let u=[...this.solarJobs.values()].filter(e=>e.ready&&e.key!==r).sort((e,t)=>e.used-t.used);for(;this.solarJobs.size>2&&u.length;){let e=u.shift();for(let t of[...e.rts,e.out])t.dispose();this.solarJobs.delete(e.key),jt.getState().report(e.key,null)}}return i.used=performance.now(),t&&this.solarOrder[0]!==r&&(this.solarOrder=[r,...this.solarOrder.filter(e=>e!==r)]),i}stepSolar(e){if(e.done<0){for(let t of e.rts)this.clearTarget(t);e.done=0;return}let t=e.steps[e.done];this.sunDepth(t.dir,e.trees);let n=this.accumW.uniforms;n.uHeight.value=this.height().texture,n.uW.value=t.w;let r;if(t.month<0)n.uMask.value.set(1,0,0,0),r=e.rts[3];else{let i=t.month-1;n.uMask.value.set(+(i%4==0),+(i%4==1),+(i%4==2),+(i%4==3)),r=e.rts[Math.floor(i/4)]}this.quad.material=this.accumW,this.draw(r,this.quadScene,this.quadCam,!1),e.done++}combine(e,t){let n=e.data.monthly_kwh,r=String(t),i=e=>+(t===0||t===e),a=t===0?e.data.annual_kwh.ghi:n.ghi[t-1];if(e.outKey===r||!e.ready)return a;let o=this.combineMat.uniforms;return o.uM0.value=e.rts[0].texture,o.uM1.value=e.rts[1].texture,o.uM2.value=e.rts[2].texture,o.uSky.value=e.rts[3].texture,o.uW0.value.set(i(1),i(2),i(3),i(4)),o.uW1.value.set(i(5),i(6),i(7),i(8)),o.uW2.value.set(i(9),i(10),i(11),i(12)),o.uDhi.value=t===0?n.dhi.reduce((e,t)=>e+t,0):n.dhi[t-1],this.quad.material=this.combineMat,this.draw(e.out,this.quadScene,this.quadCam,!0),e.outKey=r,a}async solarAt(e,t,n){let r=this.solar(e);if(!r||(await r.promise,this.disposed||!this.solarJobs.has(r.key)))return null;let i=await Promise.all(r.rts.map(e=>this.sampleAt(()=>e.texture,t,n)));if(i.some(e=>!e))return null;let a=i[3][0],o=r.data.monthly_kwh.dhi.map((e,t)=>{let n=i[Math.floor(t/4)][t%4],r=a*e;return{direct:n,diffuse:r,total:n+r}});return{months:o,svf:a,year:o.reduce((e,t)=>e+t.total,0),job:r}}async read(e){let t=new Ft(1,1,{type:_t,format:g,depthBuffer:!1}),n=new Float32Array(4);try{e(t),await this.gl.readRenderTargetPixelsAsync(t,0,0,1,1,n)}finally{t.dispose()}return n}sampleAt(e,t,n){let r=this.uvOf(t,n);return r?new Promise((t,n)=>{this.tasks.push({run:()=>{this.read(t=>{this.sample.uniforms.uTex.value=e(),this.sample.uniforms.uAt.value.set(r[0],r[1]),this.quad.material=this.sample,this.draw(t,this.quadScene,this.quadCam,!0)}).then(t,n)},cancel:()=>t(null)})}):Promise.resolve(null)}async topAt(e,t){let n=await this.sampleAt(()=>this.height().texture,e,t);return!n||n[3]<.5?{h:NaN,nx:0,nz:0,kind:`none`}:{h:n[0],nx:n[1],nz:n[2],kind:Math.round(n[3])===oo.building?`roof`:`ground`}}async hoursAt(e,t,n,r){for(let i=0;i<3&&!this.disposed;i++){let i=this.hours(e,t);if(!i||(await i.promise,this.disposed))return null;if(!this.jobs.has(i.key))continue;let a=await this.sampleAt(()=>i.rt.texture,n,r);if(a)return{hours:a[0]*i.stepHours,job:i};if(!this.uvOf(n,r))return null}return null}litAt(e,t,n,r){if(n.y<=0)return Promise.resolve(0);let i=n.clone(),a=oa(r);return new Promise((n,r)=>{this.tasks.push({run:()=>{this.read(n=>{this.sunDepth(i,a),this.point.uniforms.uP.value.set(e.x,e.y,e.z),this.point.uniforms.uN.value.copy(t),this.quad.material=this.point,this.draw(n,this.quadScene,this.quadCam,!0)}).then(e=>n(e[0]),r)},cancel:()=>r(Error(`shadow engine closed`))})})}tick(){if(this.disposed||!this.isSettled||!this.tasks.length&&!this.order.length&&!this.solarOrder.length)return;let e=this.tasks;this.tasks=[];for(let t of e)t.run();let t=ro;for(;t>0&&this.order.length;){let e=this.jobs.get(this.order[0]);e?(e.done<e.dirs.length&&(this.stepJob(e),t--),e.done>=e.dirs.length?(e.ready=!0,this.order.shift(),jt.getState().report(e.key,1),e.resolve(e)):jt.getState().report(e.key,Math.max(0,e.done)/Math.max(1,e.dirs.length))):this.order.shift()}for(t+=io;t>0&&this.solarOrder.length;){let e=this.solarJobs.get(this.solarOrder[0]);e?(e.done<e.steps.length&&(this.stepSolar(e),t--),e.done>=e.steps.length?(e.ready=!0,this.solarOrder.shift(),jt.getState().report(e.key,1),e.resolve(e)):jt.getState().report(e.key,Math.max(0,e.done)/Math.max(1,e.steps.length))):this.solarOrder.shift()}}dispose(){this.disposed=!0;for(let e of this.tasks)e.cancel();this.tasks=[];for(let e of this.jobs.values())e.ready||e.resolve(e);for(let e of this.solarJobs.values())e.ready||e.resolve(e);for(let e of this.jobs.values())e.rt.dispose(),jt.getState().report(e.key,null);for(let e of this.solarJobs.values()){for(let t of[...e.rts,e.out])t.dispose();jt.getState().report(e.key,null)}this.jobs.clear(),this.solarJobs.clear(),this.order=[],this.solarOrder=[],this.heightRT?.dispose();for(let e of[this.sunRT,this.canopyRT])e.dispose(),e.depthTexture?.dispose();for(let e of this.canopyScene.children)e.isInstancedMesh&&!this.fallbackTrees.includes(e)&&e.geometry.dispose();for(let e of this.heightMats)e?.dispose();this.depthMat.dispose(),this.accum.dispose(),this.accumW.dispose(),this.combineMat.dispose(),this.point.dispose(),this.sample.dispose(),this.quad.geometry.dispose()}},yo=null,bo=[];function xo(e){if(yo=e,e){for(let t of bo)t(e);bo=[]}}var So=()=>yo;function Co(){return yo?Promise.resolve(yo):new Promise(e=>bo.push(e))}async function wo(e,t){let n=await it(e.ref.base);if(!n)return null;let r=await Co(),i=Xt.getState(),a=Re({...i,data:n},n.point.lat,n.point.lon);if(!a)return null;let o=await r.hoursAt(a.sunDate,!1,t.x,t.z);if(!o)return null;let s=o.job.dayLength>0?Math.min(1,o.hours/o.job.dayLength):0,c=nn(a,s),l=a.days.length,u=Math.min(i.days,l),d=a.storm,f=[d?{label:`Storm`,value:st(a.depthCm),note:`${a.label}, observed at PHL (NOAA GHCN-Daily)`}:{label:`Storm`,value:st(a.depthCm),note:`illustrative size, typical late-January weather (1991–2020 normals)`},{label:`Lies for`,value:a.waterMm>0?on(c,l):`–`,note:`until it melts here`,modelled:!0},{label:`Storm-day sun`,value:h(o.hours,15),note:`direct, on ${$t(a.sunDate,!!d)} (bare trees)`,modelled:!0}];if(a.waterMm>0){let e=ge(a,u,s),t=u>0?a.days[Math.max(0,Math.ceil(u)-1)]?.date:null;f.push({label:`Day ${Math.round(u)}`,value:e<=0?`Melted`:`${Math.round(e*100)}% of the snow left`,note:t?`after the storm (${$t(t,!!d)})`:`the storm has just ended`,modelled:!0})}return d&&d.observed_clear_day!=null&&f.push({label:`At the airport`,value:`gone by the morning of day ${d.observed_clear_day}`,note:`observed snow depth at PHL (open ground)${d.later_snow_day!=null&&d.later_snow_day<=d.observed_clear_day?`; more snow fell on day ${d.later_snow_day}`:``}`}),{title:`Snow`,rows:f,source:d?`Weather observed: NOAA GHCN-Daily (PHL), NASA POWER sky. Melt modelled from the spot's sun (2024 lidar model), not a forecast. Method: snow melt (awaiting approval).`:`Weather: NOAA 1991–2020 normals (PHL), NASA POWER average sky. Melt modelled from the spot's sun (2024 lidar model), not a forecast. Method: snow melt (awaiting approval).`}}var To={dir:new H(0,1,0),intensity:0,night:0},Eo=``;function Do(e){let t=Math.min(1,Math.max(0,(e+.5)/8.5));return t*t*(3-2*t)}function Oo(e){let t=Math.min(1,Math.max(0,(2-e)/8));return t*t*(3-2*t)}function ko(){let e=B.getState();if(e.tool!==`sun`||e.mode!==`model`)return null;let t=tt.getState();if(!t.geo)return null;let n=`${t.date}|${t.minutes}`;if(n!==Eo){Eo=n;let e=ht(t.date,t.minutes,t.geo);To.dir.set(...ft(e,t.geo)),To.intensity=Do(e.el),To.night=Oo(e.el)}return To}var Ao=e=>(e>=100?Math.round(e/10)*10:Math.round(e)).toLocaleString(`en-US`);function jo(e,t=`canopy`){let n=e===!0?`leaf`:e===!1?`off`:e;if(n===`off`||t===`none`)return`trees not counted`;let r=t===`canopy`?`measured tree canopy`:`trees as crowns`;return n===`leaf`?`${r} in leaf`:`${r} bare (winter: ${Math.round(Lt*100)}% of the sun through, modelled)`}var Mo=e=>`${e.toFixed(1)} m (${Math.round(e*3.28084)} ft)`;async function No(e,t){let n=tt.getState(),i=n.geo;if(!i)return null;let a=await Co();await a.settled;let{date:o,minutes:s,trees:c}=n,u=r(o,i),d=ht(o,s,i),f=new H(...ft(d,i)),p=Ye(o),m=await a.topAt(t.x,t.z),g=new H(m.nx,Math.sqrt(Math.max(0,1-m.nx*m.nx-m.nz*m.nz)),m.nz),[_,v,y,b,x]=await Promise.all([d.el>0?a.litAt(t,g,f,c):Promise.resolve(-1),a.hoursAt(o,c,t.x,t.z),a.hoursAt(p.winter,c,t.x,t.z),a.hoursAt(p.summer,c,t.x,t.z),a.solarAt(c,t.x,t.z)]),S=a.canopy?ca(a.canopy,t.x,t.z):null,C=a.solarData,w=x?x.months.map((e,t)=>({i:t,v:e.total})).sort((e,t)=>t.v-e.v):[],T=_<0?`Sun below the horizon`:_>.75?`In direct sun`:_>.25?`Partly shaded`:`In shadow`,E=e=>e?`${h(e.hours,15)} of sun`:`–`,D=e.ref.info.ground_min_m+t.y;return{title:`Sun and shadow`,rows:[{label:l(s),value:T,note:$t(o),modelled:!0},{label:$t(o,!1),value:E(v),note:`of ${h(u.length,5)} of daylight`,modelled:!0},...o===p.winter?[]:[{label:`Dec 21`,value:E(y),note:`shortest day`,modelled:!0}],...o===p.summer?[]:[{label:`Jun 21`,value:E(b),note:`longest day`,modelled:!0}],...x&&C?[{label:`Sunlight a year`,value:`${Ao(x.year)} kWh/m²`,note:`${Math.round(x.year/C.annual_kwh.ghi*100)}% of open flat ground (${Ao(C.annual_kwh.ghi)}); typical-year weather, ${jo(c)}`,modelled:!0},{label:`By month`,value:`${eo[w[0].i]} ${Ao(w[0].v)}, ${eo[w[11].i]} ${Ao(w[11].v)}`,note:`kWh/m², most and least; sky view ${Math.round(x.svf*100)}%`,modelled:!0}]:[],...S&&S.top>0?[{label:`Tree canopy`,value:`crown ${S.base.toFixed(0)}–${S.top.toFixed(0)} m up`,note:`over this spot: 2024 lidar, canopy from 2018 land cover and 2022 NAIP`}]:[],{label:`Sunrise`,value:`${l(u.sunrise)}, sets ${l(u.sunset)}`,note:`Eastern time`},{label:`Ground`,value:Mo(D),note:`above sea level (NAVD88), 2024 lidar`}],source:`Modelled: 2024 lidar buildings and terrain, ${jo(c,a.treeSource())}; clear sky; NOAA sun position. Method: sunlight hours (approved 2026-12-13).`+(x&&C?` Sunlight energy: ${C.source.dataset}, typical year; method: solar irradiance (not yet approved).`:``)}}var Po=11,Fo=16,Io=[{id:`sun`,title:`Sun and shadow`,at:No},{id:`snow`,title:`Snow`,at:wo},{id:`flood`,title:`Flood`,at:D}];function Lo({model:e}){let{gl:t,camera:n,size:r}=At(),i=e.layers.find(e=>e.info.id===`ground`)??e.layers[0],a=(0,K.useMemo)(()=>{let e=new z;e.name=`probe`;let t=(e,t)=>new He({color:e,transparent:!0,opacity:t,depthTest:!1,depthWrite:!1,side:2,toneMapped:!1}),n=new W(new gt(.74,1,64),t(8141549,1)),r=new W(new gt(1,1.32,64),t(0xffffff,.9)),i=new W(new Qt(.74,64),t(9133302,.22)),a=new W(new Qt(.16,24),t(7153881,1)),o=new W(new gt(.9,1,64),t(8141549,.5));return[r,i,n,a,o].forEach((t,n)=>{t.rotation.x=-Math.PI/2,t.renderOrder=30+n,t.frustumCulled=!1,e.add(t)}),e.visible=!1,{g:e,pulse:o}},[]);(0,K.useEffect)(()=>(i.group.add(a.g),()=>{i.group.remove(a.g),a.g.traverse(e=>{let t=e;t.isMesh&&(t.geometry.dispose(),t.material.dispose())})}),[i,a]);let o=(0,K.useMemo)(()=>{let e=document.createElement(`div`);return e.className=`probe-layer`,e},[]),s=(0,K.useRef)(null);(0,K.useEffect)(()=>{let n=t.domElement.parentElement;if(!n)return;n.appendChild(o);let r=(0,fn.createRoot)(o);r.render((0,$.jsx)(Ro,{model:e,onCard:e=>s.current=e}));let i=e=>e.stopPropagation(),a=[`pointerdown`,`pointerup`,`wheel`,`dblclick`,`contextmenu`];for(let e of a)o.addEventListener(e,i);return()=>{for(let e of a)o.removeEventListener(e,i);o.remove(),setTimeout(()=>r.unmount(),0)}},[t,o,e]),(0,K.useEffect)(()=>{let e=e=>{e.key===`Escape`&&B.getState().probe&&B.getState().set({probe:null})};return addEventListener(`keydown`,e),()=>removeEventListener(`keydown`,e)},[]);let c=(0,K.useMemo)(()=>new H,[]),l=(0,K.useRef)(0);return Ue((e,t)=>{let u=B.getState(),d=u.probe,f=!!d&&u.mode===`model`&&u.modelIn>.999&&i.group.visible&&!u.real;if(a.g.visible=f,o.classList.toggle(`on`,f),!f||!d)return;a.g.position.set(d.x,d.y+.3,d.z),a.g.getWorldPosition(c);let p=n.isOrthographicCamera?1/Math.max(1e-6,n.zoom):n.position.distanceTo(c)*.0015;a.g.scale.setScalar(Po*p),l.current=(l.current+Math.min(t,.1))%1.8;let m=Ie?0:l.current/1.8;a.pulse.scale.setScalar(1+m*1.3),a.pulse.material.opacity=Ie?0:.55*(1-m),c.project(n);let h=(c.x+1)/2*r.width,g=(1-c.y)/2*r.height,_=s.current;if(!_)return;let v=_.offsetWidth,y=_.offsetHeight,b=h+Fo+v<r.width-8||h<r.width/2?h+Fo:h-Fo-v,x=Math.min(Math.max(8,g-Math.min(44,y/2)),Math.max(8,r.height-y-8));_.style.transform=`translate(${b.toFixed(1)}px, ${x.toFixed(1)}px)`}),null}function Ro({model:e,onCard:t}){let n=B(e=>e.probe),r=B(e=>e.tool),i=tt(e=>e.geo),a=tt(e=>`${e.date}|${Math.round(e.minutes/5)}|${e.trees}`),o=Xt(e=>`${e.scenario}|${e.depth}|${e.days}|${e.status}`),s=A(e=>`${e.level}|${e.mode}|${e.river}|${e.stage[e.river]??``}|${e.rain}|${e.handStatus}`),[c,l]=(0,K.useState)({}),[u,d]=(0,K.useState)({}),f=(0,K.useRef)(null);(0,K.useEffect)(()=>{if(!n)return;let t=f.current!==n;f.current=n,t&&l({sun:`wait`,snow:`wait`,flood:`wait`});let r=!0,i=setTimeout(()=>{for(let t of Io)t.at(e,n).then(e=>r&&l(n=>({...n,[t.id]:e}))).catch(e=>{console.warn(`probe ${t.id}:`,e),r&&l(e=>({...e,[t.id]:`error`}))})},t?0:150);return()=>{r=!1,clearTimeout(i)}},[n,e,a,o,s,r]);let p=(0,K.useRef)(null);if((0,K.useLayoutEffect)(()=>(t(p.current),()=>t(null))),!n)return null;let m=[...Io].sort((e,t)=>e.id===r?-1:+(t.id===r)),h=i?i.lat-n.z/111320:null,g=i&&h!=null?i.lon+n.x/(111320*Math.cos(h*Math.PI/180)):null;return(0,$.jsxs)(`section`,{ref:p,className:`probe-card`,role:`dialog`,"aria-label":`This spot`,children:[(0,$.jsxs)(`div`,{className:`probe-head`,children:[(0,$.jsxs)(`div`,{children:[(0,$.jsx)(`p`,{className:`probe-kicker`,children:`Probe`}),(0,$.jsx)(`h2`,{children:`This spot`}),h!=null&&g!=null&&(0,$.jsxs)(`p`,{className:`probe-where`,children:[h.toFixed(5),`° N, `,Math.abs(g).toFixed(5),`° W`]})]}),(0,$.jsx)(`button`,{type:`button`,className:`close small`,onClick:()=>B.getState().set({probe:null}),"aria-label":`Close (Esc)`,title:`Close (Esc)`,children:(0,$.jsx)(`svg`,{viewBox:`0 0 20 20`,"aria-hidden":`true`,children:(0,$.jsx)(`path`,{d:`M5 5l10 10M15 5 5 15`})})})]}),m.map(e=>{let t=c[e.id];if(t==null)return null;let n=u[e.id]??e.id===(r===`none`?`sun`:r),i=()=>d(t=>({...t,[e.id]:!n})),a=t!==`wait`&&t!==`error`,o=a?t.rows.find(e=>e.modelled)??t.rows[0]:null,s=(0,$.jsxs)(`button`,{type:`button`,className:`probe-sec-head`,"aria-expanded":n,onClick:i,children:[(0,$.jsx)(`span`,{className:`probe-sec-title`,children:a?t.title:e.title}),a&&t.rows.some(e=>e.modelled)&&(0,$.jsx)(`span`,{className:`probe-tag`,children:`modelled`}),!n&&o&&(0,$.jsx)(`span`,{className:`probe-peek`,children:o.value}),(0,$.jsx)(`svg`,{viewBox:`0 0 20 20`,"aria-hidden":`true`,className:`probe-chev`,children:(0,$.jsx)(`path`,{d:`m6 8 4 4 4-4`})})]});return a?(0,$.jsxs)(`div`,{className:`probe-sec`+(n?` open`:``),children:[s,n&&(0,$.jsxs)($.Fragment,{children:[(0,$.jsx)(`dl`,{children:t.rows.map((e,t)=>(0,$.jsxs)(`div`,{children:[(0,$.jsx)(`dt`,{children:e.label}),(0,$.jsxs)(`dd`,{children:[e.value,e.note&&(0,$.jsx)(`small`,{children:e.note})]})]},`${e.label}-${t}`))}),t.source&&(0,$.jsx)(`p`,{className:`probe-src`,children:t.source})]})]},e.id):(0,$.jsxs)(`div`,{className:`probe-sec`,children:[s,n&&(0,$.jsx)(`p`,{className:`probe-wait`,children:t===`wait`?(0,$.jsxs)($.Fragment,{children:[(0,$.jsx)(`span`,{className:`ring spin`,"aria-hidden":`true`}),` Working it out`]}):`Could not be worked out here.`})]},e.id)})]})}var zo=`
uniform float uSquash;
uniform float uExplode;
float axonSquash(float y) { return uSquash > 0.0 && y > 0.0 ? mix(y, uSquash * log(1.0 + y / uSquash), uExplode) : y; }
varying vec3 vModelPos;
`,Bo=`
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
`,Vo=`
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
`,Ho=`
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
`,Uo=`
#include <color_fragment>
{
  vec3 fn = normalize(cross(dFdx(vModelPos), dFdy(vModelPos)));
  vec2 uv;
  if (fn.y < 0.55 || !topUv(uv)) discard;
  float hrs = texture2D(uTex, uv).r * uScale;
  float v = uMode < 0.5 ? hrs : meltDays(hrs);
  diffuseColor.rgb = rampAt((v - uMin) / max(uMax - uMin, 1e-3));
}`,Wo=`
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
}`,Go=class{meshes=[];uniforms={uTex:{value:null},uHeight:{value:null},uSize:{value:1},uTexel:{value:1/to},uScale:{value:1},uMin:{value:0},uMax:{value:1},uMode:{value:0},uRamp:{value:ne.map(e=>new U(e))},uWater:{value:15},uAir:{value:1},uSunK:{value:0},uDays:{value:0},uCover:{value:1}};mats=[];shown=!1;constructor(e,t){this.uniforms.uSize.value=e.ref.info.size_m;let n={uSquash:e.feature.uSquash,uExplode:e.feature.uExplode},r=[],i=e.layers.find(e=>e.info.id===`ground`),a=e.layers.find(e=>e.kind===`feature`),o=e.layers.find(e=>e.info.id===`trees`);i&&r.push([`ground`,i.meshes,null]),a&&r.push([`building`,e.features,a.clip]),o&&t===`snow`&&r.push([`tree`,o.meshes,o.clip]);for(let[e,s,c]of r){let r=e===`ground`?i:e===`building`?a:o,l=this.material(t,e,c,n);for(let n of s){if(!n.isMesh||!n.geometry?.attributes.position)continue;let i;if(n.isInstancedMesh){let e=n,t=new he(e.geometry,l,e.count);t.instanceMatrix=e.instanceMatrix,i=t}else i=new W(n.geometry,l);i.name=`overlay-${t}-${e}`,i.frustumCulled=!1,i.renderOrder=3,i.receiveShadow=t===`snow`,i.castShadow=!1,i.visible=!1,i.matrixAutoUpdate=!1,r.group.add(i),this.meshes.push(i)}}}material(e,t,n,r){let i={transparent:!0,depthWrite:!1,polygonOffset:!0,polygonOffsetFactor:-2,polygonOffsetUnits:-4,clippingPlanes:n?[n]:[]},a=e===`ramp`?new He({...i,color:`#ffffff`,opacity:.92,toneMapped:!1}):new qe({...i,color:`#ffffff`,roughness:.92,metalness:0,flatShading:!0});a.clipShadows=!0,a.defines={...t===`ground`?{}:{AXON_SQUASH:``},...t===`tree`?{AXON_TREE:``}:{AXON_TOP:``}};let o=this.uniforms;return a.onBeforeCompile=t=>{Object.assign(t.uniforms,o,r),t.vertexShader=t.vertexShader.replace(`#include <common>`,`#include <common>\n${zo}`).replace(`#include <project_vertex>`,Bo).replace(`#include <worldpos_vertex>`,Vo),t.fragmentShader=t.fragmentShader.replace(`#include <common>`,`#include <common>\n${Ho}\nfloat vSnow = 0.0;`).replace(`#include <color_fragment>`,e===`ramp`?Uo:Wo),e===`snow`&&(t.fragmentShader=t.fragmentShader.replace(`#include <emissivemap_fragment>`,`#include <emissivemap_fragment>
totalEmissiveRadiance += diffuseColor.rgb * 0.16 * vSnow;`))},a.customProgramCacheKey=()=>`axon-overlay-${e}-${t}`,this.mats.push(a),a}show(e){if(e!==this.shown){this.shown=e;for(let t of this.meshes)t.visible=e}}dispose(){for(let e of this.meshes)e.removeFromParent();for(let e of this.mats)e.dispose();this.meshes.length=0}};function Ko({model:e}){let t=(0,K.useMemo)(()=>new Go(e,`snow`),[e]),n=(0,K.useMemo)(()=>{let t=new Go(e,`ramp`);return t.uniforms.uRamp.value=ce.map(e=>new U(e)),t.uniforms.uMode.value=1,t},[e]);(0,K.useEffect)(()=>()=>{t.dispose(),n.dispose()},[t,n]);let r=B(e=>e.tool);return(0,K.useEffect)(()=>{r===`snow`&&it(e.ref.base)},[r,e]),Ue(()=>{let e=B.getState(),r=Xt.getState(),i=e.tool===`snow`&&e.mode===`model`&&r.data?Re(r,r.data.point.lat,r.data.point.lon):null,a=So(),o=a&&i?a.hours(i.sunDate,!1,!0):null,s=!!o&&!!a&&!!i&&o.ready&&e.modelIn>.999&&i.waterMm>0;if(s){let e=We(i,r.days,o.dayLength),s=i.days.length,c=nn(i,0)??s,l=Math.min(c,nn(i,1)??s);for(let e of[t,n]){let t=e.uniforms;t.uTex.value=o.rt.texture,t.uHeight.value=a.height().texture,t.uScale.value=o.stepHours,t.uWater.value=i.waterMm,t.uCover.value=Math.min(1,.35+i.depthCm/12)}let u=Math.max(0,r.days);t.uniforms.uDays.value=u,t.uniforms.uAir.value=u>0?e.air/u:1e-6,t.uniforms.uSunK.value=u>0?e.sunK/u:0,n.uniforms.uAir.value=i.waterMm/Math.max(c,.001),n.uniforms.uSunK.value=Math.max(0,i.waterMm/Math.max(l,.001)-i.waterMm/Math.max(c,.001))/Math.max(o.dayLength,.001),n.uniforms.uDays.value=r.days,n.uniforms.uMin.value=l,n.uniforms.uMax.value=c}t.show(s&&r.view===`cover`),n.show(s&&r.view===`melt`)}),null}var qo=14,Jo=24,Yo=ne.map(e=>new U(e)),Xo=v.map(e=>new U(e)),Zo=0;function Qo({model:e}){let{gl:t}=At();(0,K.useEffect)(()=>vt(e.ref.info),[e]);let n=(0,K.useMemo)(()=>new vo(t,e),[t,e]);(0,K.useEffect)(()=>(xo(n),n.settled.then(()=>{let e=n.solarData,t=n.canopy,r=e?e.source.months_selected.map(e=>e.year):[];xt.setState({solar:e?{ghi:e.monthly_kwh.ghi,dhi:e.monthly_kwh.dhi,annualGhi:e.annual_kwh.ghi,dataset:e.source.dataset,credit:e.source.credit,years:`${Math.min(...r)}–${Math.max(...r)}`}:null,canopy:t?{area:Number(t.info.stats.canopy_m2??0),share:Number(t.info.stats.canopy_share??0),extent:`2018 City / UVM land cover and NAIP 2022`,height:`USGS 3DEP lidar, winter 2024–25`}:null})}),()=>{xo(null),n.dispose()}),[n]);let i=(0,K.useMemo)(()=>{let t=new Go(e,`ramp`);return t.uniforms.uRamp.value=Yo,t.uniforms.uMode.value=0,t},[e]);return(0,K.useEffect)(()=>()=>i.dispose(),[i]),Ue((e,t)=>{n.tick();let a=B.getState(),o=tt.getState();if(o.playing&&o.geo){if(a.tool!==`sun`||a.mode!==`model`)o.set({playing:!1});else if(o.playMode===`year`){let[e]=L(o.date),n=Bt(e),r=Ot(o.date);Math.floor(Zo)!==r&&(Zo=r),Zo+=Math.min(t,.1)*n/(Ie?48:Jo),Zo>=n?o.set({date:Ve(e,n),playing:!1}):Math.floor(Zo)!==r&&o.set({date:Ve(e,Math.floor(Zo))})}else{let{lo:e,hi:n}=ut(r(o.date,o.geo)),i=n-e,a=o.minutes+Math.min(t,.1)*i/(Ie?28:qo);a>=n?o.set({minutes:n,playing:!1}):o.set({minutes:a})}}let s=a.tool===`sun`&&a.mode===`model`,c=i.uniforms,l=!1;if(s&&o.view===`hours`){let e=n.hours(o.date,o.trees,!0);l=!!e&&e.ready&&a.modelIn>.999,l&&e&&(c.uTex.value=e.rt.texture,c.uHeight.value=n.height().texture,c.uScale.value=e.stepHours,c.uMin.value=0,c.uMax.value=Math.max(.25,e.dayLength),c.uRamp.value=Yo)}else if(s&&o.view===`solar`){let e=n.solar(o.trees,!0);if(l=!!e&&e.ready&&a.modelIn>.999,l&&e){let t=n.combine(e,o.solarMonth);c.uTex.value=e.out.texture,c.uHeight.value=n.height().texture,c.uScale.value=1,c.uMin.value=0,c.uMax.value=Math.max(1,t),c.uRamp.value=Xo}}i.show(l)}),null}function $o({model:e,size:t}){return(0,$.jsxs)($.Fragment,{children:[(0,$.jsx)(Qo,{model:e,size:t}),(0,$.jsx)(Ko,{model:e,size:t}),(0,$.jsx)(Za,{model:e,size:t}),(0,$.jsx)(Lo,{model:e,size:t})]})}var es=18,ts=new H(-500,900,-350).normalize(),ns=new U(1,.97,.92),rs=new U(1,1,1),is=(e,t,n)=>Math.min(1,Math.max(0,(e-t)/(n-t)));function as({model:e,size:t}){let{gl:n,camera:r,scene:i}=At(),o=(0,K.useMemo)(()=>{let n=new z;n.name=`model`,n.position.set(t/2,0,t/2);for(let t of e.layers)n.add(t.group);return n.visible=!1,n},[e,t]),s=Ae?2048:4096,c=(0,K.useMemo)(()=>{let e=new tn(`#ffffff`,0);return e.castShadow=!0,e.shadow.mapSize.set(s,s),e.shadow.bias=-3e-4,e.shadow.normalBias=.4,e.shadow.radius=2.5,e},[s]),l=(0,K.useMemo)(()=>{let n=.78*t+.3*e.top;return{l:-n,r:n,b:-n,t:n}},[t,e]),u=(0,K.useMemo)(()=>new Pi,[]);(0,K.useEffect)(()=>{let n=c.shadow.camera;n.left=l.l,n.right=l.r,n.bottom=l.b,n.top=l.t,n.near=10,n.far=8e3,n.updateProjectionMatrix(),u.reset(),c.target.position.set(t/2,e.top*.35,t/2),c.position.copy(c.target.position).addScaledVector(ts,3e3),c.target.updateMatrixWorld()},[c,e,t,l,u]),(0,K.useEffect)(()=>{n.compileAsync(o,r,i).catch(()=>{})},[n,o,r,i]),(0,K.useEffect)(()=>{let e=setTimeout(()=>void Kt(),3e3);return()=>clearTimeout(e)},[e]),(0,K.useEffect)(()=>(n.shadowMap.autoUpdate=!1,n.shadowMap.needsUpdate=!0,()=>{n.shadowMap.autoUpdate=!0}),[n]),(0,K.useEffect)(()=>{let t=e.feature,n=(n,r)=>{let i=t.uFeatA.value.image.data,a=t.uFeatB.value.image.data,o=t.uFeatMix.value;for(let e=0;e<i.length;e++)(e&3)!=3&&(i[e]+=(a[e]-i[e])*o);Ut(e.buildings,n,e.stats,a),t.uFeatA.value.needsUpdate=t.uFeatB.value.needsUpdate=!0,t.uFeatMix.value=r||Ie?1:0},r=B.getState().colorBy;return r!==`clay`&&n(r,!0),B.subscribe(e=>{e.colorBy!==r&&(r=e.colorBy,n(r,e.modelIn<.01))})},[e]);let d=(0,K.useRef)(null),f=(0,K.useMemo)(()=>new a(new U(`#cfd6de`),2e3,12e3),[]),p=(0,K.useRef)(0),m=(0,K.useMemo)(()=>{let t=t=>e.layers.find(e=>e.info.id===t),n=(e,t,n)=>{`axonDraw`in e.userData||(e.userData.axonDraw=e.material,e.userData.axonDrawDepth=e.customDepthMaterial),e.material=t,n&&(e.customDepthMaterial=n)},r=e=>{for(let t of e.buildings)`axonDrawGeometry`in t.mesh.userData||(t.mesh.userData.axonDrawGeometry=t.mesh.geometry),t.mesh.geometry=t.geometry,n(t.mesh,t.material);let r=t(`ground`);for(let t of r?.meshes??[]){let i=e.groundMaterial(t);i&&(n(t,i),r.fades.includes(i)||r.fades.push(i))}let i=t(`trees`),o=i?e.realTrees(i.meshes):null;for(let t of i?.meshes??[]){let r=e.treeMaterial(t);r&&(n(t,r.material,r.depth),t.userData.axonCast=t.castShadow,t.castShadow=!1)}o&&i&&o.group.parent!==i.group&&i.group.add(o.group),p.current=a()},i=()=>{for(let t of e.layers)for(let e of t.meshes)`axonDraw`in e.userData&&(e.material=e.userData.axonDraw,e.customDepthMaterial=e.userData.axonDrawDepth,`axonDrawGeometry`in e.userData&&(e.geometry=e.userData.axonDrawGeometry),`axonCast`in e.userData&&(e.castShadow=e.userData.axonCast),delete e.userData.axonCast,delete e.userData.axonDraw,delete e.userData.axonDrawDepth,delete e.userData.axonDrawGeometry);e.layers.find(e=>e.info.id===`trees`)?.group.getObjectByName(`real-trees`)?.removeFromParent(),p.current=0},a=()=>e.layers.reduce((e,t)=>e+t.meshes.length,0);return{on:r,off:i,count:a}},[e]);(0,K.useEffect)(()=>{let t=!0,a=!1,o=async t=>{if(a)return;a=!0;let o=new z,s=(e,t)=>{let n=new W(e,t);n.frustumCulled=!1,o.add(n)};for(let e of t.buildings)s(e.geometry,e.material);for(let n of e.layers)for(let e of n.meshes){let r=n.info.id===`ground`?t.groundMaterial(e):null;r&&s(e.geometry,r)}let c=t.realTrees(e.layers.find(e=>e.info.id===`trees`)?.meshes??[]);for(let e of c?.group.children??[]){let t=new he(e.geometry,e.material,1);t.frustumCulled=!1,o.add(t)}let l=[i.environment,i.fog];i.environment=t.env,i.fog=f;let u=Promise.resolve();try{u=n.compileAsync(o,r,i)}catch(e){console.warn(`real look: precompile`,e)}[i.environment,i.fog]=l,await u.catch(()=>{})},s=async r=>{if(r===`real`){let r=B.getState();d.current||r.set({lookBusy:!0});let a=await ja(e,n).catch(e=>(console.warn(`real look:`,e),null));if(!t)return;if(!a)return B.getState().set({look:`drawing`,lookBusy:!1});if(B.getState().look===`real`&&await o(a),!t||(B.getState().set({lookBusy:!1}),B.getState().look!==`real`))return;m.on(a),i.environment=a.env,i.fog=f,d.current=a}else m.off(),d.current&&(i.environment=null,i.fog=null),d.current=null;h.current=``},c=B.getState().look;c===`real`&&s(c);let l=B.subscribe(e=>{e.look!==c&&(c=e.look,s(c))});return()=>{t=!1,l(),d.current&&s(`drawing`)}},[e,n,i,r,f,m]);let h=(0,K.useRef)(``),g=(0,K.useRef)(0),_=(0,K.useMemo)(()=>[],[]),v=(0,K.useRef)(null),y=(0,K.useMemo)(()=>({corners:[0,1,2,3].map(()=>new V),centre:new V,dir:new H,c:new H,t:new H,t0:new H}),[]);return Ue((a,b)=>{let x=B.getState(),S=x.explode,C=x.modelIn;o.visible=C>.001,e.feature.uExplode.value=S,e.feature.uGrow.value=is(C,.25,1),e.instance.uGrow.value=is(C,.1,.75),e.feature.uFeatMix.value<1&&(e.feature.uFeatMix.value=Math.min(1,e.feature.uFeatMix.value+b/.5));let w=x.cut<.999&&C>.999,T=Mr(x.cut*e.featureTop,e.squash,S);e.layers.forEach((t,n)=>{let r=t.off*S;t.group.position.y=r;let i=is(C,n*.05,n*.05+.3)*(t.sheet?is(S,.04,.3):1),a=!!d.current&&t.info.id===`parcels`;t.group.visible=!a&&x.modelVisible[n]!==!1&&(t.kind===`flat`?i>.001:C>.001);for(let e of t.fades)e.opacity=i,e.transparent=i<.999||e.userData.transparent===!0,e.depthWrite=i>.5;t.clip&&(t.clip.constant=w?r+T:1e6),t.kind===`feature`&&(e.ghostClip.constant=-(r+T))});for(let t of e.ghosts)t.visible=w;for(let t of e.caps)t.visible=w;let E=d.current,D=ko(),O=D?D.dir:E?E.sunDir:ts;if(c.position.copy(c.target.position).addScaledVector(O,3e3),c.intensity=(E?E.sunI:2.8)*C*(D?D.intensity:1),c.color.copy(E?ns:rs),E&&D){Ki.transmittance(O,y.t),Ki.transmittance(E.sunDir,y.t0),y.t.divide(y.t0);let e=.2126*y.t.x+.7152*y.t.y+.0722*y.t.z;c.intensity*=e,c.color.setRGB(ns.r*y.t.x/e,ns.g*y.t.y/e,ns.b*y.t.z/e)}c.castShadow=C>.001&&(!D||D.intensity>.001);let k=`full`;if(E){m.count()!==p.current&&(m.on(E),h.current=``);for(let e of E.buildings)za(e.material,w);let a=e.layers.find(e=>e.info.id===`trees`),d=a?E.realTrees(a.meshes):null;if(d){for(let e of d.materials)za(e,w);let e=r,t=e.isOrthographicCamera?e.zoom*n.getPixelRatio():4;d.update(r,a.group,t,S)&&g.current++;let i=D?tt.getState().trees:`leaf`;d.setMode(i!==`bare`,i!==`off`)&&g.current++}let T=C>.001?E.env:null;i.environment!==T&&(i.environment=T);let A=C>.001?f:null;i.fog!==A&&(i.fog=A);let j=E.uniforms;j.uTint.value=x.colorBy===`clay`?0:1,j.uLive.value=+!!D,D&&E.needLift(),j.uDay.value=D?D.intensity:1,j.uNight.value=D?D.night:0,E.sky.update(O);let M=1;if(D){let e=c.intensity/Math.max(.001,C)*Math.max(0,O.y)+E.sky.irradiance;M=Math.min(2.83,Math.max(1,Math.sqrt(E.eFull/Math.max(.001,e)))),c.intensity*=M}j.uBounce.value=Ta*c.intensity*Math.max(0,O.y)/Math.max(.001,C),j.uSunW.value.copy(O),i.environmentIntensity=M;let N=o.position,ee=S<.002&&C>.999;ee&&!v.current&&(v.current=new ki(e.features,t));let P=ee&&v.current?Ni(r,v.current,N,_):null;if(E.tiles){let e=r,t=e.isOrthographicCamera?e.zoom*n.getPixelRatio():0;if(P&&P.length&&t>0){let e=P.map(e=>e.x-N.x),n=P.map(e=>e.z-N.z),r=[Math.min(...e)-25,Math.min(...n)-25,Math.max(...e)+25,Math.max(...n)+25];y.corners[0].set(r[0],r[1]),y.corners[1].set(r[2],r[1]),y.corners[2].set(r[2],r[3]),y.corners[3].set(r[0],r[3]);let i=P[P.length>>1];y.centre.set(i.x-N.x,i.z-N.z),E.tiles.update(E.tiles.wanted(y.corners,y.centre,t),b)}else E.tiles.update([],b)}let F=u.update(c,P&&P.length?P:null,l,s),te=u.texel;c.shadow.radius=Math.min(4,Math.max(1.5,.3/te)),c.shadow.normalBias=Math.min(.4,Math.max(.04,te*.9)),c.shadow.bias=-5e-5,k=u.rect?`${u.rect.l.toFixed(1)},${u.rect.b.toFixed(1)},${(u.rect.r-u.rect.l).toFixed(1)}`:`full`,F&&(h.current=``),r.getWorldDirection(y.dir),y.c.copy(N).sub(r.position);let I=y.c.dot(y.dir);f.near=I-450,f.far=I+9e3}else u.rect&&u.rect!==l&&u.update(c,null,l,s)&&(h.current=``),c.shadow.radius=2.5,c.shadow.normalBias=.4,c.shadow.bias=-3e-4;let A=`${S.toFixed(4)}|${C.toFixed(3)}|${w?T.toFixed(2):`-`}|${x.modelVisible.join()}|${E?`real`:`drawing`}|${O.x.toFixed(4)},${O.y.toFixed(4)},${O.z.toFixed(4)}|${k}|${g.current}`;if(A!==h.current){h.current=A,n.shadowMap.needsUpdate=!0;let t=E?e.layers.find(e=>e.info.id===`trees`):null,r=E&&t?E.realTrees(t.meshes):null,i=!!(E&&r&&!D&&S<.02&&C>.999&&t.group.visible&&x.modelVisible[e.layers.indexOf(t)]!==!1);E&&r&&i&&E.treeShade.render(n,r.group,E.sunDir,t.group),E&&(E.uniforms.uTreeShadeOn.value=+!!i)}}),(0,$.jsxs)($.Fragment,{children:[(0,$.jsx)(`primitive`,{object:o}),(0,$.jsx)(`primitive`,{object:c}),(0,$.jsx)(`primitive`,{object:c.target}),(0,$.jsx)(os,{model:e,size:t}),(0,$.jsx)(ss,{model:e,size:t}),(0,$.jsx)(cs,{model:e}),(0,$.jsx)($o,{model:e,size:t})]})}function os({model:e,size:t}){let n=t+es,r=(0,K.useMemo)(()=>[new H(-18,0,-18),new H(n,0,-18),new H(n,0,n),new H(-18,0,n),new H(-18,0,-18)],[-18,n]),i=(0,K.useRef)([]),a=(0,K.useRef)(null),{camera:o,size:s}=At(),c=(0,K.useMemo)(()=>new H,[]),l=e.layers.length,u=[[-18,-18],[n,-18],[n,n],[-18,n]];return Ue(()=>{let t=B.getState(),n=t.explode,r=n>.04&&t.modelIn>.5,u=t=>e.layers[t].yMin+e.layers[t].off*n;i.current.forEach((e,n)=>{if(!e)return;e.position.y=u(n),e.visible=r&&t.modelVisible[n]!==!1;let i=document.getElementById(`mtag-${n}`);i&&Dt(i,c.set(-18,u(n),-18),o,s)});let d=a.current;d&&(d.position.y=u(0),d.scale.y=Math.max(u(l-1)-u(0),.001),d.visible=r)}),(0,$.jsxs)(`group`,{children:[e.layers.map((e,t)=>(0,$.jsx)(`group`,{ref:e=>void(i.current[t]=e),visible:!1,children:(0,$.jsx)(zt,{points:r,color:`#a78bfa`,lineWidth:1,transparent:!0,opacity:.7})},e.info.id)),(0,$.jsx)(`group`,{ref:a,visible:!1,children:u.map(([e,t])=>(0,$.jsx)(zt,{points:[new H(e,0,t),new H(e,1,t)],color:`#a78bfa`,lineWidth:1,dashed:!0,dashSize:.012,gapSize:.008,transparent:!0,opacity:.6},`${e}${t}`))})]})}function ss({model:t,size:n}){let{camera:r,gl:i,scene:a}=At();return(0,K.useEffect)(()=>{let o=i.domElement,s=t.layers.findIndex(e=>e.kind===`feature`),c=new Ft(1,1),l=new Uint8Array(4),u=new G,d=new G,f=new G,m=new U,h=0,g=null,_=null,v=0,y=t.layers.findIndex(e=>e.info.id===`trees`),b=e=>{let n=B.getState(),p=s>=0&&n.modelVisible[s]!==!1&&t.features.length>0,h=y>=0&&n.modelVisible[y]!==!1&&t.treeMeshes.length>0&&!!t.treePick;if(n.mode!==`model`||n.modelIn<.999||!p&&!h)return-1;let g=o.getBoundingClientRect(),_=(e.clientX-g.left)/g.width*2-1,v=-((e.clientY-g.top)/g.height*2-1);d.copy(r.projectionMatrix),f.copy(r.projectionMatrixInverse),r.projectionMatrix.premultiply(u.makeScale(g.width,g.height,1).multiply(new G().makeTranslation(-_,-v,0)));let b=t.features.map(e=>e.material),x=t.treeMeshes.map(e=>e.material);t.pick.side=B.getState().cut<.999?2:0;for(let e of t.features)e.material=t.pick;if(t.treePick)for(let e of t.treeMeshes)e.material=t.treePick;let S=r.layers.mask;r.layers.set(7);let C=a.background;a.background=null;let w=[i.shadowMap.autoUpdate,i.shadowMap.needsUpdate];i.shadowMap.autoUpdate=i.shadowMap.needsUpdate=!1,i.getClearColor(m);let T=i.getClearAlpha(),E=i.getRenderTarget();i.setRenderTarget(c),i.setClearColor(0,0),i.clear(),i.render(a,r),i.readRenderTargetPixels(c,0,0,1,1,l),i.setRenderTarget(E),i.setClearColor(m,T),[i.shadowMap.autoUpdate,i.shadowMap.needsUpdate]=w,a.background=C,r.layers.mask=S,t.features.forEach((e,t)=>e.material=b[t]),t.treeMeshes.forEach((e,t)=>e.material=x[t]),r.projectionMatrix.copy(d),r.projectionMatrixInverse.copy(f);let D=l[0]+l[1]*256+l[2]*65536-1;return D>=1048576?D-1048576<t.trees.length?D:-1:D<t.buildings.length||!t.buildings.length?D:-1},x=()=>{t.feature.uHover.value=-1,o.style.cursor=``;let e=B.getState();e.hover?.head&&e.set({hover:null})},S=n=>{h=0;let r=g;if(!r||r.buttons)return x();if(n-v<40){h=requestAnimationFrame(S);return}v=n;let i=b(r);if(i<0)return x();let a=o.getBoundingClientRect(),s={x:r.clientX-a.left,y:r.clientY-a.top,text:[]};if(i>=1048576){t.feature.uHover.value=-1,o.style.cursor=``;let n=t.trees[i-Vr];B.getState().set({hover:{...s,head:et(n),rows:e(n)}});return}t.feature.uHover.value=i,o.style.cursor=`pointer`;let c=t.buildings[i];B.getState().set({hover:{...s,head:de(c,i),rows:Fe(c,i)}})},C=e=>{e.pointerType!==`touch`&&(g=e,h||=requestAnimationFrame(S))},w=()=>{g=null,x()},T=e=>{_={x:e.clientX,y:e.clientY,t:performance.now()}},E=e=>{let t=_;if(_=null,!t||Math.hypot(e.clientX-t.x,e.clientY-t.y)>5||performance.now()-t.t>700)return;let n=B.getState();if(n.mode!==`model`||n.modelIn<.999)return;let r=b(e),i=r>=0&&r<1048576;n.set({pinned:i?r:null,probe:i||r>=1048576?null:k(e)})},D=new p,O=t.layers.findIndex(e=>e.info.id===`ground`),k=e=>{if(O<0)return null;let i=o.getBoundingClientRect();D.setFromCamera(new V((e.clientX-i.left)/i.width*2-1,-((e.clientY-i.top)/i.height*2-1)),r);let a=t.layers[O],s=D.intersectObjects(a.meshes.filter(e=>e.isMesh&&e.visible),!1);if(!s.length)return null;let c=s[0].point;return{x:c.x-n/2,y:c.y-a.group.position.y,z:c.z-n/2}};o.addEventListener(`pointermove`,C),o.addEventListener(`pointerleave`,w),o.addEventListener(`pointerdown`,T),o.addEventListener(`pointerup`,E);let A=B.subscribe((e,t)=>{(e.mode!==t.mode||e.modelIn<.999&&t.modelIn>=.999)&&x()});return()=>{o.removeEventListener(`pointermove`,C),o.removeEventListener(`pointerleave`,w),o.removeEventListener(`pointerdown`,T),o.removeEventListener(`pointerup`,E),A(),h&&cancelAnimationFrame(h),x(),c.dispose()}},[r,i,a,t,n]),null}function cs({model:e}){let t=B(e=>e.pinned),n=e.layers.find(e=>e.kind===`feature`);return(0,K.useEffect)(()=>{if(e.feature.uPin.value=t??-1,t==null||!n)return;let r=[];for(let n of e.features){let e=n.geometry.attributes.position,i=n.geometry.attributes.featureId,a=n.geometry.index,o=a?a.count:e.count;for(let n=0;n<o;n+=3){let o=a?a.getX(n):n;if(Math.round(i.getX(o))===t)for(let t=0;t<3;t++){let i=a?a.getX(n+t):n+t;r.push(e.getX(i),e.getY(i),e.getZ(i))}}}if(!r.length)return;let i=new ot;i.setAttribute(`position`,new se(r,3));let a=new xe(i,24),o=a.attributes.position.array,s=new Float32Array(o.length),c=new di,l=new Di(c,new ci({color:7153881,linewidth:2.2})),u=new Di(c,new ci({color:8141549,linewidth:1.2,transparent:!0,opacity:.35,depthTest:!1}));l.renderOrder=6,u.renderOrder=5;let d=-1,f=t=>{if(!(Math.abs(t-d)<1e-4)){d=t;for(let n=0;n<o.length;n+=3)s[n]=o[n],s[n+1]=Mr(o[n+1],e.squash,t),s[n+2]=o[n+2];c.setPositions(s)}};f(B.getState().explode);let p=B.subscribe(e=>f(e.explode));return n.group.add(u,l),()=>{p(),n.group.remove(u,l),i.dispose(),a.dispose(),c.dispose(),l.material.dispose(),u.material.dispose()}},[t,e,n]),(0,K.useEffect)(()=>()=>void(e.feature.uPin.value=-1),[e]),null}export{as as ModelScene,Xr as loadModel};