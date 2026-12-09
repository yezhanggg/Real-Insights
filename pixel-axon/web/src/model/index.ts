// The Model mode chunk: loaded with import("./model") only when a site's 3D model is opened, so the voxel
// viewer's bundle carries none of GLTFLoader, the meshopt decoder or three-mesh-bvh.
export { type LoadedModel, loadModel } from "./load";
export { ModelScene } from "./ModelScene";
