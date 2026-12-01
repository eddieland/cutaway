/**
 * Types for the KTX2 container library that ships in three's addons. three's own type package has none for it.
 * Only what the bake calls is declared; the shapes were read from the installed file
 * (`node_modules/three/examples/jsm/libs/ktx-parse.module.js`, ktx-parse 1.0 in three r187).
 */
declare module 'three/examples/jsm/libs/ktx-parse.module.js' {
    export interface KTX2Sample {
        bitOffset: number
        bitLength: number
        channelType: number
        samplePosition: number[]
        sampleLower: number
        sampleUpper: number
    }

    export interface KTX2DataFormatDescriptor {
        vendorId: number
        descriptorType: number
        versionNumber: number
        colorModel: number
        colorPrimaries: number
        transferFunction: number
        flags: number
        texelBlockDimension: number[]
        bytesPlane: number[]
        samples: KTX2Sample[]
    }

    export interface KTX2Level {
        levelData: Uint8Array
        uncompressedByteLength: number
    }

    export interface KTX2Container {
        vkFormat: number
        typeSize: number
        pixelWidth: number
        pixelHeight: number
        pixelDepth: number
        layerCount: number
        faceCount: number
        levelCount: number
        supercompressionScheme: number
        levels: KTX2Level[]
        dataFormatDescriptor: KTX2DataFormatDescriptor[]
        keyValue: Record<string, string | Uint8Array>
    }

    export function createDefaultContainer(): KTX2Container
    export function read(data: Uint8Array): KTX2Container
    export function write(container: KTX2Container, options?: { keepWriter?: boolean }): Uint8Array

    export const KHR_DF_MODEL_RGBSDA: number
    export const KHR_DF_PRIMARIES_BT709: number
    export const KHR_DF_TRANSFER_SRGB: number
    export const KHR_DF_CHANNEL_RGBSDA_RED: number
    export const KHR_DF_CHANNEL_RGBSDA_GREEN: number
    export const KHR_DF_CHANNEL_RGBSDA_BLUE: number
    export const KHR_DF_CHANNEL_RGBSDA_ALPHA: number
    export const KHR_DF_SAMPLE_DATATYPE_LINEAR: number
    export const KHR_SUPERCOMPRESSION_ZSTD: number
    export const VK_FORMAT_R8G8B8A8_SRGB: number
}
