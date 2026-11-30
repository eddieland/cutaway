import type { ChunkSink, DecodedChunk } from "@cutaway/stream";
import { BufferAttribute, Group, Mesh, PlaneGeometry, type Material, type Texture } from "three";
import type { WebGPURenderer } from "three/webgpu";
import {
  createChunkLook,
  createChunkMaterial,
  createWorldGroundMaterial,
  type ChunkLook,
} from "./chunks.tsl.ts";
import type { StageUniforms } from "./stage.tsl.ts";
import { GeometryUploader, createChunkGeometry } from "./uploader.ts";

export interface ChunkMeshesOptions {
  readonly renderer: WebGPURenderer;
  readonly stage: StageUniforms;
  readonly palette: Texture;
  readonly chunkSizeM: number;
  /**
   * The material for a chunk of a given district. Leave it out for one shared material.
   * Whoever supplies materials also disposes them.
   */
  readonly materialFor?: (district: number) => Material;
}

interface Entry {
  readonly meshes: Mesh[];
  shown: boolean;
  visible: boolean;
  triangles: number;
  bytes: number;
}

/**
 * The last step of streaming, and the only one that touches the GPU: decoded chunks in,
 * meshes out. It implements the streamer's `ChunkSink`, one upload per slice.
 *
 * three's own culling is off for every mesh here. Whether a chunk is drawn is decided by
 * the exhibit, through `setVisible`.
 */
export class ChunkMeshes implements ChunkSink<DecodedChunk> {
  readonly object = new Group();
  readonly look: ChunkLook = createChunkLook();
  /** Bytes handed to the GPU since the start. Only ever grows. */
  uploadedBytes = 0;
  /** Bytes of geometry currently on the GPU, shown or still arriving. */
  heldBytes = 0;
  /** Triangles in chunks that are shown, whether or not they are drawn this frame. */
  shownTriangles = 0;
  shownChunks = 0;
  /** Meshes (draw calls) of chunks that are both shown and visible. */
  drawnMeshes = 0;

  readonly #options: ChunkMeshesOptions;
  readonly #uploader: GeometryUploader;
  readonly #entries = new Map<number, Entry>();
  readonly #spare: Mesh[] = [];
  readonly #ownMaterial: Material | null;

  constructor(options: ChunkMeshesOptions) {
    this.#options = options;
    this.#uploader = new GeometryUploader(options.renderer);
    this.#ownMaterial =
      options.materialFor === undefined
        ? createChunkMaterial(options.stage, options.palette, this.look)
        : null;
  }

  /** The shared material, when no `materialFor` was given. Warm this one. */
  get material(): Material | null {
    return this.#ownMaterial;
  }

  get uploader(): GeometryUploader {
    return this.#uploader;
  }

  sliceCount(decoded: DecodedChunk): number {
    return decoded.parts.length;
  }

  uploadSlice(slot: number, cx: number, cz: number, decoded: DecodedChunk, slice: number): void {
    const part = decoded.parts[slice];
    if (part === undefined) return;
    let entry = this.#entries.get(slot);
    if (entry === undefined) {
      entry = { meshes: [], shown: false, visible: true, triangles: 0, bytes: 0 };
      this.#entries.set(slot, entry);
    }
    const geometry = createChunkGeometry(part.vertices, null);
    geometry.setIndex(new BufferAttribute(part.indices, 1));
    const material = this.#options.materialFor?.(decoded.district) ?? this.#ownMaterial;
    if (material === null) return;
    const mesh = this.#spare.pop() ?? new Mesh(geometry, material);
    mesh.geometry = geometry;
    mesh.material = material;
    // Rule 4: three is the canvas, not the lesson. Its culling stays off.
    mesh.frustumCulled = false;
    mesh.position.set(cx * this.#options.chunkSizeM, 0, cz * this.#options.chunkSizeM);
    mesh.updateMatrixWorld();
    // A hue per chunk from its coordinates: neighbours differ, and a chunk keeps its colour.
    mesh.userData["hue"] = (((cx * 7 + cz * 13) % 17) + 17) / 17;
    this.#uploader.upload(geometry);
    const bytes = part.vertices.byteLength + part.indices.byteLength;
    this.uploadedBytes += bytes;
    this.heldBytes += bytes;
    entry.bytes += bytes;
    entry.triangles += part.indices.length / 3;
    entry.meshes.push(mesh);
  }

  show(slot: number): void {
    const entry = this.#entries.get(slot);
    if (entry === undefined || entry.shown) return;
    entry.shown = true;
    this.shownChunks += 1;
    this.shownTriangles += entry.triangles;
    for (const mesh of entry.meshes) {
      mesh.visible = entry.visible;
      this.object.add(mesh);
    }
    if (entry.visible) this.drawnMeshes += entry.meshes.length;
  }

  evict(slot: number): void {
    const entry = this.#entries.get(slot);
    if (entry === undefined) return;
    this.#entries.delete(slot);
    this.heldBytes -= entry.bytes;
    if (entry.shown) {
      this.shownChunks -= 1;
      this.shownTriangles -= entry.triangles;
      if (entry.visible) this.drawnMeshes -= entry.meshes.length;
    }
    for (const mesh of entry.meshes) {
      this.object.remove(mesh);
      mesh.geometry.dispose();
      mesh.geometry = this.#uploader.placeholder;
      // Meshes are reused: three keeps per-mesh draw state that a fresh mesh would leak.
      this.#spare.push(mesh);
    }
  }

  /** Draw this chunk or not. The exhibit's own culling calls this; three's is off. */
  setVisible(slot: number, visible: boolean): void {
    const entry = this.#entries.get(slot);
    if (entry === undefined || entry.visible === visible) return;
    entry.visible = visible;
    if (!entry.shown) return;
    for (const mesh of entry.meshes) mesh.visible = visible;
    this.drawnMeshes += visible ? entry.meshes.length : -entry.meshes.length;
  }

  /** Compile the pipelines for `materials` ahead of first use. */
  async warm(
    materials: readonly Material[],
    scene: Parameters<GeometryUploader["warm"]>[1],
    camera: Parameters<GeometryUploader["warm"]>[2],
  ): Promise<void> {
    // One at a time: each compile yields to the frame loop while it waits.
    for (const material of materials) {
      // oxlint-disable-next-line no-await-in-loop -- sequential on purpose, see above
      await this.#uploader.warm(material, scene, camera);
    }
  }

  dispose(): void {
    // Deleting from a Map while iterating it is well defined: removed keys are skipped.
    for (const slot of this.#entries.keys()) this.evict(slot);
    this.#spare.length = 0;
    this.#ownMaterial?.dispose();
    this.#uploader.dispose();
  }
}

/** A ground quad that follows the camera. Dispose its geometry and material when done. */
export function createWorldGround(stage: StageUniforms, chunkSizeM: number, sizeM: number): Mesh {
  const geometry = new PlaneGeometry(sizeM, sizeM);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new Mesh(geometry, createWorldGroundMaterial(stage, chunkSizeM));
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}
