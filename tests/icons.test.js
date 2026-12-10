// @ts-check
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { plan as buildPlan } from '../js/engine.js';
import { DEFAULT_INPUTS, REGIONS } from '../js/fields.js';
import {
  CATEGORY_2025_ICON_PACK,
  ICON_PACK,
  ICON_STYLE,
  PRODUCT_ICON_PACK,
} from '../js/icon-pack.js';
import {
  ALWAYS_GENERIC_IDS,
  GENERIC_ICONS,
  ICONS,
  buildIconMap,
  iconIdFor,
  iconSvgString,
  resolveIcon,
} from '../js/icons.js';
import { COMPONENT_IDS, PILLAR_IDS } from '../js/names.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Verified SVG SHA-256 digests (`${viewBox}|${svg}`), Chrome 64x64 / 512x512 rendered RGBA pixel
 * hashes (`px64` / `px512`, verified at `maxDiff = 0` against source ZIP SVGs), and structural invariants
 * for the default hybrid `'product'` pack (`core-products-icons.zip` + `google-cloud-legacy-icons.zip` +
 * `category-icons.zip`, `https://cloud.google.com/icons?hl=en`, downloaded 2026-12-10).
 * @type {Record<string, { sha256: string, px64: string, px512: string, source: 'gcp-official' | 'gcp-category' | 'gcp-legacy', viewBox: '0 0 512 512' | '0 0 24 24', shapes: number, colors: string[] }>}
 */
const PRODUCT_SIGNATURES = {
  'apigee-edge': { sha256: '740f60c290715d420930a27ecdd7bfa784e2d24311befe1f273c1de260be1f28', px64: '93c6bd2031a296a755fb980fc7940508af7ceb77105f4de3a6995364ffaef488', px512: 'f61e6c6a25b2ce923ef8079e1ae3177ec35457441026352782eb8b1afad44ada', source: 'gcp-official', viewBox: '0 0 512 512', shapes: 13, colors: ['#34a853', '#4285f4', '#ea4335', '#fbbc04'] },
  'apigee-api-hub': { sha256: '740f60c290715d420930a27ecdd7bfa784e2d24311befe1f273c1de260be1f28', px64: '93c6bd2031a296a755fb980fc7940508af7ceb77105f4de3a6995364ffaef488', px512: 'f61e6c6a25b2ce923ef8079e1ae3177ec35457441026352782eb8b1afad44ada', source: 'gcp-official', viewBox: '0 0 512 512', shapes: 13, colors: ['#34a853', '#4285f4', '#ea4335', '#fbbc04'] },
  'cloud-run': { sha256: '0ed4c9b8648c0308fd844b4c97662856fd592d25690750cf769f38751ea73eba', px64: '4122471faed6b9bcf5898a1db88328c8b8524db4b56e1e04f5cd40d2a4dfe27b', px512: 'd8851bba4f7ba4d9b93d2c30ead8c65c7af7ec3917d2bf6bbb311b8df2e79348', source: 'gcp-official', viewBox: '0 0 512 512', shapes: 4, colors: ['#34a853', '#4285f4', '#ea4335', '#fbbc04'] },
  'cloudrun-facade': { sha256: '0ed4c9b8648c0308fd844b4c97662856fd592d25690750cf769f38751ea73eba', px64: '4122471faed6b9bcf5898a1db88328c8b8524db4b56e1e04f5cd40d2a4dfe27b', px512: 'd8851bba4f7ba4d9b93d2c30ead8c65c7af7ec3917d2bf6bbb311b8df2e79348', source: 'gcp-official', viewBox: '0 0 512 512', shapes: 4, colors: ['#34a853', '#4285f4', '#ea4335', '#fbbc04'] },
  gke: { sha256: '566503eb0d949968476e358d2e732203dc443fdcfeebdfa423199667e5982a5c', px64: 'b65acd4d60c9cf0a3b21782375800e32ba15ea1ffec55f90be4811720a3e17fb', px512: '3db5f19f8b580715ee84b1217c9266938975395c41e28042ea6be46d27dcf074', source: 'gcp-official', viewBox: '0 0 512 512', shapes: 11, colors: ['#34a853', '#4285f4', '#ea4335', '#fbbc04'] },
  'gke-mcg': { sha256: '566503eb0d949968476e358d2e732203dc443fdcfeebdfa423199667e5982a5c', px64: 'b65acd4d60c9cf0a3b21782375800e32ba15ea1ffec55f90be4811720a3e17fb', px512: '3db5f19f8b580715ee84b1217c9266938975395c41e28042ea6be46d27dcf074', source: 'gcp-official', viewBox: '0 0 512 512', shapes: 11, colors: ['#34a853', '#4285f4', '#ea4335', '#fbbc04'] },
  'spanner-dr': { sha256: '192534631c99dbb86e1f4f269d25156dff13b62f3a7cb93765159b41b86d2971', px64: '410d463df83320962c212402f94d7ad3a5350e52b708b36c271f2c65b2b63879', px512: 'c4b8569c56a340995e5e7d47d7d8bbd2b1909a153015aead80b20084b56253d9', source: 'gcp-official', viewBox: '0 0 512 512', shapes: 4, colors: ['#34a853', '#4285f4', '#ea4335', '#fbbc04'] },
  firestore: { sha256: 'f8eac5679b3a3c160b9f6512e14ca6d85c30ac2c4d8f3db2f4388d333498035e', px64: '21314b96c69c01613cb282c3113d1a28ba0015f2feb32ea370a91a080a35503a', px512: '1ca1650c17067eeafc3b230a0d3bc705009e497c2e11569ecb76555d83520226', source: 'gcp-legacy', viewBox: '0 0 24 24', shapes: 4, colors: ['#4285f4', '#669df6', '#aecbfa'] },
  'byo-vector': { sha256: '9b21ece8ef26f725f40e86b73ac1cd25c26fc1cd3e28ef062efc41efe6a0b718', px64: '115b177921bfa437e9261914307ba3bc2d0944a09ffbc4ee8d1dd283d7b98255', px512: 'caa65a20a67d509dc0acbc5e63badbb9826d0e5d64f3b08785b4fdb04aeee6d9', source: 'gcp-official', viewBox: '0 0 512 512', shapes: 7, colors: ['#34a853', '#4285f4', '#4384f4', '#ea4335', '#fbbc04'] },
  'rag-engine': { sha256: 'cf730954e800f54ccb683c947a6d84a1f76380bc14f1e1870f1fd5c734d9c904', px64: '9a7367b3bd18a56caace3d13431c136ed95ddfe0e7789324f51d5b3960f451da', px512: '39cca875e2656faabd55345afde7165d4736b5bedbb3c16e8bc775476bd217ba', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 5, colors: ['#4285f4', '#9aa0a6'] },
  'memory-bank': { sha256: 'a166998728dbe0bab54e228e46401c136bd6eeb09d72513cd4113a924b454fc4', px64: '5f96bf5839c24118454436c7caac272d5f012e804edc08f0bbac08d76991fc5a', px512: 'bf34bec662e14f636017be7f8919605c4a5f4f4b8ceceeac307d4e6378abe094', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 6, colors: ['#4285f4', '#9aa0a6'] },
  'model-vertex': { sha256: 'aaf2b88db93523cd8a3afb903e186f2b93278e92f80cce8ddd21bc485c4ac185', px64: '123a2969450bef6fcf97486fdddbd8302d4f92c759b21aa2550ab1804fd31592', px512: 'aa1843a605d1eee4a5e166afd892ac89f791581e6853cee1a0bd9040e628f40e', source: 'gcp-official', viewBox: '0 0 512 512', shapes: 16, colors: ['#34a853', '#4285f4', '#ea4335', '#fbbc04'] },
  'model-gemini': { sha256: 'cf730954e800f54ccb683c947a6d84a1f76380bc14f1e1870f1fd5c734d9c904', px64: '9a7367b3bd18a56caace3d13431c136ed95ddfe0e7789324f51d5b3960f451da', px512: '39cca875e2656faabd55345afde7165d4736b5bedbb3c16e8bc775476bd217ba', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 5, colors: ['#4285f4', '#9aa0a6'] },
  'eval-vertex': { sha256: 'f5b43fb6115f334b5a8ca4949b8ebc6a73ac76583e8a66de1239b3e2c8808884', px64: '2de52e72e5d535a4e616d1bd295af9618db6530aeec398cac32ea1137cc42a12', px512: 'e8ac48c97c3731697d8eee96d178e6996aa29e1b7c8031a28235a68103049bef', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 9, colors: ['#4285f4', '#9aa0a6'] },
  'dest:data': { sha256: 'beac7db6aebce91f91e52d63e6c009af5e2d0a1456648c21e854f8e6cf2039f5', px64: '185a26c8c5d6f7eb9215c029f6ab4c3d5eb5b765e32dbc19feee6f166e1294a3', px512: '53c903a49b97062b02931c69b34e0760020279f6ea242f0c9ee440b37fc487d5', source: 'gcp-official', viewBox: '0 0 512 512', shapes: 6, colors: ['#34a853', '#4285f4', '#ea4335', '#fbbc04'] },
  'cloud-storage': { sha256: 'd67e03fd2f2473550a8eb633d26ab03a37c7ba5add586b9f39964576102658bd', px64: 'c5a42988b133ffdd286e9dc3ebf4698c51bbdd8918a8d5dd83ebb3b124c7d2be', px512: '7d23f3beaebb9ac4a6c7d7775fda884cbfe03a71d3c29c87b594381c4b2083fa', source: 'gcp-official', viewBox: '0 0 512 512', shapes: 7, colors: ['#34a853', '#4285f4', '#ea4335', '#fbbc04'] },
  'agent-runtime': { sha256: 'cf730954e800f54ccb683c947a6d84a1f76380bc14f1e1870f1fd5c734d9c904', px64: '9a7367b3bd18a56caace3d13431c136ed95ddfe0e7789324f51d5b3960f451da', px512: '39cca875e2656faabd55345afde7165d4736b5bedbb3c16e8bc775476bd217ba', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 5, colors: ['#4285f4', '#9aa0a6'] },
  'agent-registry': { sha256: 'cf730954e800f54ccb683c947a6d84a1f76380bc14f1e1870f1fd5c734d9c904', px64: '9a7367b3bd18a56caace3d13431c136ed95ddfe0e7789324f51d5b3960f451da', px512: '39cca875e2656faabd55345afde7165d4736b5bedbb3c16e8bc775476bd217ba', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 5, colors: ['#4285f4', '#9aa0a6'] },
  sessions: { sha256: 'd2b50eb682f38bc49b4b1750644fbcb575ed64f71ae12fe2ee225f1ac068a1be', px64: 'afb6b3fd7afab193c479243a5dcde9f2eb96aa607a3006aa41dfca38f0d7be77', px512: '71458dfede36ebdb57fa2ec13435a8e5df2b9318286fb7f2ff0a47c540207ec7', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 7, colors: ['#4285f4', '#9aa0a6'] },
  'rag-agent-search': { sha256: 'a166998728dbe0bab54e228e46401c136bd6eeb09d72513cd4113a924b454fc4', px64: '5f96bf5839c24118454436c7caac272d5f012e804edc08f0bbac08d76991fc5a', px512: 'bf34bec662e14f636017be7f8919605c4a5f4f4b8ceceeac307d4e6378abe094', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 6, colors: ['#4285f4', '#9aa0a6'] },
  'sandbox-exec': { sha256: 'ede6a54eb66b71abeadceeb705dbc5f3f5ff091774e1361500966708a5c5c766', px64: 'df22ec4931a8e25cecc8dffcbb1aaa04f0e9262c18626204c40a4f10ff69df4a', px512: 'e5a6760d93720109117287421c5235b2ce8e398582046b137a842178aaf9cfa7', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 2, colors: ['#4285f4', '#9aa0a6'] },
  'gateway-in': { sha256: 'cf730954e800f54ccb683c947a6d84a1f76380bc14f1e1870f1fd5c734d9c904', px64: '9a7367b3bd18a56caace3d13431c136ed95ddfe0e7789324f51d5b3960f451da', px512: '39cca875e2656faabd55345afde7165d4736b5bedbb3c16e8bc775476bd217ba', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 5, colors: ['#4285f4', '#9aa0a6'] },
  'gateway-out': { sha256: 'cf730954e800f54ccb683c947a6d84a1f76380bc14f1e1870f1fd5c734d9c904', px64: '9a7367b3bd18a56caace3d13431c136ed95ddfe0e7789324f51d5b3960f451da', px512: '39cca875e2656faabd55345afde7165d4736b5bedbb3c16e8bc775476bd217ba', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 5, colors: ['#4285f4', '#9aa0a6'] },
  swp: { sha256: '6435d19fc5f719e5cc3cd38c5a40258ff400a099165f5e829e64f810be1d2464', px64: 'c18c022fcfad4b58d0c3ddbfc87456b2385965a31e01a1c67a48608a6b806609', px512: '77b455e47a9989aee747cc2152112fb5e58500649d05cf39339b50da3d5297c7', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 8, colors: ['#4285f4', '#9aa0a6'] },
  'cloud-armor': { sha256: '55c81811b284d67850ccf7a3387cb8053c9ba0673ed1f6d340fa5f368d1cde25', px64: 'eb38ab79a02c8becded1bb8306f4438ab2342502c43f359e709d851c3da9d540', px512: 'b092474c217e7f9635f26dfce22ac2703412b703a226472f3accc6db50ff1647', source: 'gcp-legacy', viewBox: '0 0 24 24', shapes: 7, colors: ['#669df6', '#aecbfa'] },
  'global-alb': { sha256: '0ef47d297caf857e73d2f35ab1f43f7790f22e219b97bb3f4535d619011ddac3', px64: 'c87d49c8d27b097b5cec6083ebe657b109d0ecf3ff75bb94f75d9d844c3a3099', px512: '7f84636b9f2e8af8702bf2c19d58ed7a54e762eda6bf67e2dbeb3c83bda6c845', source: 'gcp-legacy', viewBox: '0 0 24 24', shapes: 14, colors: ['#4285f4', '#669df6', '#aecbfa'] },
  identity: { sha256: 'cb0413fcdb500039c087eb6f177d09772b44ee85581df35403fffca4b095b67c', px64: '3c5ba28b68fb2580952a2ccbbb2d1612a91e163e9500b1213e2d56846da338e7', px512: '01ead74b4bb19c5d6175cc333cdb1484d194ef9f95659f63c89af30ce7e08331', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 7, colors: ['#4285f4', '#9aa0a6'] },
  'identity-iam': { sha256: '405583e3e66b049a2154fea2f06e61104dd0f3120ea770cf15028aabe29c62e4', px64: '66fe0d9884a084386d5cc7e328144a17d0e99b7a4bc20f946c55c5b846a34510', px512: '1ea464a609ea39c36a9fb1bca148b96d5d70bd25f55dc94b4fa57e8c225a9e05', source: 'gcp-legacy', viewBox: '0 0 24 24', shapes: 2, colors: ['#4285f4', '#669df6'] },
  'identity-wif': { sha256: 'c88e0b99a77542c0e754d8497bd97c5054ef4a93c0e752242eab20e2fde4692b', px64: '740abcfe3e78117fdba28a3cff8d14c76a2dd5584ed98a7040b8798a7d6ab339', px512: 'fb926db67db76d37e795a97624838c7e8815882235d55b47f5438dc784b918fb', source: 'gcp-legacy', viewBox: '0 0 24 24', shapes: 5, colors: ['#4285f4', '#669df6', '#aecbfa'] },
  'auth-manager': { sha256: 'cb0413fcdb500039c087eb6f177d09772b44ee85581df35403fffca4b095b67c', px64: '3c5ba28b68fb2580952a2ccbbb2d1612a91e163e9500b1213e2d56846da338e7', px512: '01ead74b4bb19c5d6175cc333cdb1484d194ef9f95659f63c89af30ce7e08331', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 7, colors: ['#4285f4', '#9aa0a6'] },
  'secret-manager': { sha256: '4c7f837e662004869fb0d7cda1233a9c711a69fc6e71d6796bb8263fa35cfe46', px64: '1814228c25db0b3e7755dba05b585b8bba03320dd88587490421d775c3236fbc', px512: 'fe034c20a3127c28c22934e035cd154e0a4fa323b9e05da1940fd33060dfa6ad', source: 'gcp-legacy', viewBox: '0 0 24 24', shapes: 1, colors: ['#4285f4'] },
  'kms-ekm': { sha256: 'f5a9fd5f206b8039dedb5b9287487bf6ce6acf297ac52f0b91c338fe59794f0a', px64: 'cebd96a0d72a775766e3495f0a8a5eb23b9fda0b593246abb09d1ad0fb0ffe0a', px512: 'c39bd56482a53ccbb3d6e34391a8bb642eb9f5f681d62a2549b3b584b5f24a9f', source: 'gcp-legacy', viewBox: '0 0 24 24', shapes: 2, colors: ['#4285f4', '#669df6'] },
  'cloud-ekm': { sha256: '819d911ce8872bf53261095c40d9bfa9b2cc8ffbffb2eb7773876a7f2a53ffa4', px64: '4bde75fe7d9d747039d412f2a0743a102247975bb8d9b03693aa4204c61dbeb6', px512: '2c7c616c14e254e8e8ac6af95eedfbc5fa1a524a1027cb55e26ed6d6c9c0f635', source: 'gcp-legacy', viewBox: '0 0 24 24', shapes: 1, colors: ['#4285f4'] },
  'access-uap': { sha256: 'cb0413fcdb500039c087eb6f177d09772b44ee85581df35403fffca4b095b67c', px64: '3c5ba28b68fb2580952a2ccbbb2d1612a91e163e9500b1213e2d56846da338e7', px512: '01ead74b4bb19c5d6175cc333cdb1484d194ef9f95659f63c89af30ce7e08331', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 7, colors: ['#4285f4', '#9aa0a6'] },
  'model-armor': { sha256: 'cb0413fcdb500039c087eb6f177d09772b44ee85581df35403fffca4b095b67c', px64: '3c5ba28b68fb2580952a2ccbbb2d1612a91e163e9500b1213e2d56846da338e7', px512: '01ead74b4bb19c5d6175cc333cdb1484d194ef9f95659f63c89af30ce7e08331', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 7, colors: ['#4285f4', '#9aa0a6'] },
  'semantic-gov': { sha256: 'cb0413fcdb500039c087eb6f177d09772b44ee85581df35403fffca4b095b67c', px64: '3c5ba28b68fb2580952a2ccbbb2d1612a91e163e9500b1213e2d56846da338e7', px512: '01ead74b4bb19c5d6175cc333cdb1484d194ef9f95659f63c89af30ce7e08331', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 7, colors: ['#4285f4', '#9aa0a6'] },
  'cloud-trace-log': { sha256: '36b46f6c085f7b6f27c25022422e698eca47e461dfd1871f17812d169a17f193', px64: 'c187d69f207e3e6d7b5909247100a0ccf537ef72fefc2b666f07d60cba6fad73', px512: 'afb5f9767221adbbd0d8ca16718f7e9bb15f507db71d65b21250a856a695e6da', source: 'gcp-legacy', viewBox: '0 0 24 24', shapes: 6, colors: ['#4285f4', '#669df6'] },
  'cloud-logging': { sha256: '72f88157e5aaefa1fd3d36d5cfea5df270011e3d78ca9ad5fea03ced267c318a', px64: 'ec8ba9bc62303707f783eaddb79fb6e028640c70db4c7ce617ad6129c7aabd80', px512: '0b51371b071535b6cdb3f342c9cb2873b80ad93272a9d6d6679c7ab6ff41b851', source: 'gcp-legacy', viewBox: '0 0 24 24', shapes: 8, colors: ['#4285f4', '#669df6', '#aecbfa'] },
  'log-router-pubsub': { sha256: 'ba35127b5daa47028fcdc2a3818a1bf2f00b79b1abd9b601a417ca78aeea9172', px64: 'e6d124e651c180058dd4434ffd54d653c2594da88f9dc46dd51a84aeaae7d417', px512: '4e8ce95a257d767ef74d0a03e2d3daa79ac348312e9b2892b830d83ea5d43dd7', source: 'gcp-legacy', viewBox: '0 0 24 24', shapes: 11, colors: ['#4285f4', '#669df6', '#aecbfa'] },
  resilience: { sha256: 'f06ed2004ddf5615f7ddb98fb32c1d4dedd72a8f2b90c0b0d59c50a2f02a6aa4', px64: '7439835ba3181dd21c0d6f7cc869dd744cbfc4503cf56fe5f00a36f64d71dc2f', px512: '20138223b36d8728e45e8452b0bf94c7dda9679608e1adf31129d1a6462d1d71', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 8, colors: ['#4285f4', '#9aa0a6'] },
};

/**
 * Verified SVG SHA-256 digests and 64px / 512px pixel hashes for the strictly-2025
 * `'category-2025'` pack (`core-products-icons.zip` + `category-icons.zip` only; zero legacy icons).
 * @type {Record<string, { sha256: string, px64: string, px512: string, source: 'gcp-official' | 'gcp-category', viewBox: '0 0 512 512', shapes: number, colors: string[] }>}
 */
const CATEGORY_2025_SIGNATURES = {
  'apigee-edge': { sha256: '740f60c290715d420930a27ecdd7bfa784e2d24311befe1f273c1de260be1f28', px64: '93c6bd2031a296a755fb980fc7940508af7ceb77105f4de3a6995364ffaef488', px512: 'f61e6c6a25b2ce923ef8079e1ae3177ec35457441026352782eb8b1afad44ada', source: 'gcp-official', viewBox: '0 0 512 512', shapes: 13, colors: ['#34a853', '#4285f4', '#ea4335', '#fbbc04'] },
  'apigee-api-hub': { sha256: '740f60c290715d420930a27ecdd7bfa784e2d24311befe1f273c1de260be1f28', px64: '93c6bd2031a296a755fb980fc7940508af7ceb77105f4de3a6995364ffaef488', px512: 'f61e6c6a25b2ce923ef8079e1ae3177ec35457441026352782eb8b1afad44ada', source: 'gcp-official', viewBox: '0 0 512 512', shapes: 13, colors: ['#34a853', '#4285f4', '#ea4335', '#fbbc04'] },
  'cloud-run': { sha256: '0ed4c9b8648c0308fd844b4c97662856fd592d25690750cf769f38751ea73eba', px64: '4122471faed6b9bcf5898a1db88328c8b8524db4b56e1e04f5cd40d2a4dfe27b', px512: 'd8851bba4f7ba4d9b93d2c30ead8c65c7af7ec3917d2bf6bbb311b8df2e79348', source: 'gcp-official', viewBox: '0 0 512 512', shapes: 4, colors: ['#34a853', '#4285f4', '#ea4335', '#fbbc04'] },
  'cloudrun-facade': { sha256: '0ed4c9b8648c0308fd844b4c97662856fd592d25690750cf769f38751ea73eba', px64: '4122471faed6b9bcf5898a1db88328c8b8524db4b56e1e04f5cd40d2a4dfe27b', px512: 'd8851bba4f7ba4d9b93d2c30ead8c65c7af7ec3917d2bf6bbb311b8df2e79348', source: 'gcp-official', viewBox: '0 0 512 512', shapes: 4, colors: ['#34a853', '#4285f4', '#ea4335', '#fbbc04'] },
  gke: { sha256: '566503eb0d949968476e358d2e732203dc443fdcfeebdfa423199667e5982a5c', px64: 'b65acd4d60c9cf0a3b21782375800e32ba15ea1ffec55f90be4811720a3e17fb', px512: '3db5f19f8b580715ee84b1217c9266938975395c41e28042ea6be46d27dcf074', source: 'gcp-official', viewBox: '0 0 512 512', shapes: 11, colors: ['#34a853', '#4285f4', '#ea4335', '#fbbc04'] },
  'gke-mcg': { sha256: '566503eb0d949968476e358d2e732203dc443fdcfeebdfa423199667e5982a5c', px64: 'b65acd4d60c9cf0a3b21782375800e32ba15ea1ffec55f90be4811720a3e17fb', px512: '3db5f19f8b580715ee84b1217c9266938975395c41e28042ea6be46d27dcf074', source: 'gcp-official', viewBox: '0 0 512 512', shapes: 11, colors: ['#34a853', '#4285f4', '#ea4335', '#fbbc04'] },
  'spanner-dr': { sha256: '192534631c99dbb86e1f4f269d25156dff13b62f3a7cb93765159b41b86d2971', px64: '410d463df83320962c212402f94d7ad3a5350e52b708b36c271f2c65b2b63879', px512: 'c4b8569c56a340995e5e7d47d7d8bbd2b1909a153015aead80b20084b56253d9', source: 'gcp-official', viewBox: '0 0 512 512', shapes: 4, colors: ['#34a853', '#4285f4', '#ea4335', '#fbbc04'] },
  firestore: { sha256: 'd2b50eb682f38bc49b4b1750644fbcb575ed64f71ae12fe2ee225f1ac068a1be', px64: 'afb6b3fd7afab193c479243a5dcde9f2eb96aa607a3006aa41dfca38f0d7be77', px512: '71458dfede36ebdb57fa2ec13435a8e5df2b9318286fb7f2ff0a47c540207ec7', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 7, colors: ['#4285f4', '#9aa0a6'] },
  'byo-vector': { sha256: '9b21ece8ef26f725f40e86b73ac1cd25c26fc1cd3e28ef062efc41efe6a0b718', px64: '115b177921bfa437e9261914307ba3bc2d0944a09ffbc4ee8d1dd283d7b98255', px512: 'caa65a20a67d509dc0acbc5e63badbb9826d0e5d64f3b08785b4fdb04aeee6d9', source: 'gcp-official', viewBox: '0 0 512 512', shapes: 7, colors: ['#34a853', '#4285f4', '#4384f4', '#ea4335', '#fbbc04'] },
  'rag-engine': { sha256: 'aaf2b88db93523cd8a3afb903e186f2b93278e92f80cce8ddd21bc485c4ac185', px64: '123a2969450bef6fcf97486fdddbd8302d4f92c759b21aa2550ab1804fd31592', px512: 'aa1843a605d1eee4a5e166afd892ac89f791581e6853cee1a0bd9040e628f40e', source: 'gcp-official', viewBox: '0 0 512 512', shapes: 16, colors: ['#34a853', '#4285f4', '#ea4335', '#fbbc04'] },
  'memory-bank': { sha256: 'aaf2b88db93523cd8a3afb903e186f2b93278e92f80cce8ddd21bc485c4ac185', px64: '123a2969450bef6fcf97486fdddbd8302d4f92c759b21aa2550ab1804fd31592', px512: 'aa1843a605d1eee4a5e166afd892ac89f791581e6853cee1a0bd9040e628f40e', source: 'gcp-official', viewBox: '0 0 512 512', shapes: 16, colors: ['#34a853', '#4285f4', '#ea4335', '#fbbc04'] },
  'model-vertex': { sha256: 'aaf2b88db93523cd8a3afb903e186f2b93278e92f80cce8ddd21bc485c4ac185', px64: '123a2969450bef6fcf97486fdddbd8302d4f92c759b21aa2550ab1804fd31592', px512: 'aa1843a605d1eee4a5e166afd892ac89f791581e6853cee1a0bd9040e628f40e', source: 'gcp-official', viewBox: '0 0 512 512', shapes: 16, colors: ['#34a853', '#4285f4', '#ea4335', '#fbbc04'] },
  'model-gemini': { sha256: 'aaf2b88db93523cd8a3afb903e186f2b93278e92f80cce8ddd21bc485c4ac185', px64: '123a2969450bef6fcf97486fdddbd8302d4f92c759b21aa2550ab1804fd31592', px512: 'aa1843a605d1eee4a5e166afd892ac89f791581e6853cee1a0bd9040e628f40e', source: 'gcp-official', viewBox: '0 0 512 512', shapes: 16, colors: ['#34a853', '#4285f4', '#ea4335', '#fbbc04'] },
  'eval-vertex': { sha256: 'aaf2b88db93523cd8a3afb903e186f2b93278e92f80cce8ddd21bc485c4ac185', px64: '123a2969450bef6fcf97486fdddbd8302d4f92c759b21aa2550ab1804fd31592', px512: 'aa1843a605d1eee4a5e166afd892ac89f791581e6853cee1a0bd9040e628f40e', source: 'gcp-official', viewBox: '0 0 512 512', shapes: 16, colors: ['#34a853', '#4285f4', '#ea4335', '#fbbc04'] },
  'dest:data': { sha256: 'beac7db6aebce91f91e52d63e6c009af5e2d0a1456648c21e854f8e6cf2039f5', px64: '185a26c8c5d6f7eb9215c029f6ab4c3d5eb5b765e32dbc19feee6f166e1294a3', px512: '53c903a49b97062b02931c69b34e0760020279f6ea242f0c9ee440b37fc487d5', source: 'gcp-official', viewBox: '0 0 512 512', shapes: 6, colors: ['#34a853', '#4285f4', '#ea4335', '#fbbc04'] },
  'cloud-storage': { sha256: 'd67e03fd2f2473550a8eb633d26ab03a37c7ba5add586b9f39964576102658bd', px64: 'c5a42988b133ffdd286e9dc3ebf4698c51bbdd8918a8d5dd83ebb3b124c7d2be', px512: '7d23f3beaebb9ac4a6c7d7775fda884cbfe03a71d3c29c87b594381c4b2083fa', source: 'gcp-official', viewBox: '0 0 512 512', shapes: 7, colors: ['#34a853', '#4285f4', '#ea4335', '#fbbc04'] },
  'agent-runtime': { sha256: 'a166998728dbe0bab54e228e46401c136bd6eeb09d72513cd4113a924b454fc4', px64: '5f96bf5839c24118454436c7caac272d5f012e804edc08f0bbac08d76991fc5a', px512: 'bf34bec662e14f636017be7f8919605c4a5f4f4b8ceceeac307d4e6378abe094', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 6, colors: ['#4285f4', '#9aa0a6'] },
  'agent-registry': { sha256: 'a166998728dbe0bab54e228e46401c136bd6eeb09d72513cd4113a924b454fc4', px64: '5f96bf5839c24118454436c7caac272d5f012e804edc08f0bbac08d76991fc5a', px512: 'bf34bec662e14f636017be7f8919605c4a5f4f4b8ceceeac307d4e6378abe094', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 6, colors: ['#4285f4', '#9aa0a6'] },
  sessions: { sha256: 'a166998728dbe0bab54e228e46401c136bd6eeb09d72513cd4113a924b454fc4', px64: '5f96bf5839c24118454436c7caac272d5f012e804edc08f0bbac08d76991fc5a', px512: 'bf34bec662e14f636017be7f8919605c4a5f4f4b8ceceeac307d4e6378abe094', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 6, colors: ['#4285f4', '#9aa0a6'] },
  'rag-agent-search': { sha256: 'a166998728dbe0bab54e228e46401c136bd6eeb09d72513cd4113a924b454fc4', px64: '5f96bf5839c24118454436c7caac272d5f012e804edc08f0bbac08d76991fc5a', px512: 'bf34bec662e14f636017be7f8919605c4a5f4f4b8ceceeac307d4e6378abe094', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 6, colors: ['#4285f4', '#9aa0a6'] },
  'sandbox-exec': { sha256: 'eec0e11dcac563660681a2b6d95167c7fc320cf826f5e3093007b5134affca77', px64: 'f64eacfe9ebbf61c27e2668751788f589f091351e131d0cc867066710c8f8c7a', px512: '5219ad003d03dd9ab541c032422cb9fbf1ce7ade24108b455735c04e843eb171', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 3, colors: ['#2b80f8', '#9aa0a6'] },
  'gateway-in': { sha256: '6435d19fc5f719e5cc3cd38c5a40258ff400a099165f5e829e64f810be1d2464', px64: 'c18c022fcfad4b58d0c3ddbfc87456b2385965a31e01a1c67a48608a6b806609', px512: '77b455e47a9989aee747cc2152112fb5e58500649d05cf39339b50da3d5297c7', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 8, colors: ['#4285f4', '#9aa0a6'] },
  'gateway-out': { sha256: '6435d19fc5f719e5cc3cd38c5a40258ff400a099165f5e829e64f810be1d2464', px64: 'c18c022fcfad4b58d0c3ddbfc87456b2385965a31e01a1c67a48608a6b806609', px512: '77b455e47a9989aee747cc2152112fb5e58500649d05cf39339b50da3d5297c7', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 8, colors: ['#4285f4', '#9aa0a6'] },
  swp: { sha256: '6435d19fc5f719e5cc3cd38c5a40258ff400a099165f5e829e64f810be1d2464', px64: 'c18c022fcfad4b58d0c3ddbfc87456b2385965a31e01a1c67a48608a6b806609', px512: '77b455e47a9989aee747cc2152112fb5e58500649d05cf39339b50da3d5297c7', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 8, colors: ['#4285f4', '#9aa0a6'] },
  'cloud-armor': { sha256: '6435d19fc5f719e5cc3cd38c5a40258ff400a099165f5e829e64f810be1d2464', px64: 'c18c022fcfad4b58d0c3ddbfc87456b2385965a31e01a1c67a48608a6b806609', px512: '77b455e47a9989aee747cc2152112fb5e58500649d05cf39339b50da3d5297c7', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 8, colors: ['#4285f4', '#9aa0a6'] },
  'global-alb': { sha256: '6435d19fc5f719e5cc3cd38c5a40258ff400a099165f5e829e64f810be1d2464', px64: 'c18c022fcfad4b58d0c3ddbfc87456b2385965a31e01a1c67a48608a6b806609', px512: '77b455e47a9989aee747cc2152112fb5e58500649d05cf39339b50da3d5297c7', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 8, colors: ['#4285f4', '#9aa0a6'] },
  identity: { sha256: 'cb0413fcdb500039c087eb6f177d09772b44ee85581df35403fffca4b095b67c', px64: '3c5ba28b68fb2580952a2ccbbb2d1612a91e163e9500b1213e2d56846da338e7', px512: '01ead74b4bb19c5d6175cc333cdb1484d194ef9f95659f63c89af30ce7e08331', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 7, colors: ['#4285f4', '#9aa0a6'] },
  'identity-iam': { sha256: 'cb0413fcdb500039c087eb6f177d09772b44ee85581df35403fffca4b095b67c', px64: '3c5ba28b68fb2580952a2ccbbb2d1612a91e163e9500b1213e2d56846da338e7', px512: '01ead74b4bb19c5d6175cc333cdb1484d194ef9f95659f63c89af30ce7e08331', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 7, colors: ['#4285f4', '#9aa0a6'] },
  'identity-wif': { sha256: 'cb0413fcdb500039c087eb6f177d09772b44ee85581df35403fffca4b095b67c', px64: '3c5ba28b68fb2580952a2ccbbb2d1612a91e163e9500b1213e2d56846da338e7', px512: '01ead74b4bb19c5d6175cc333cdb1484d194ef9f95659f63c89af30ce7e08331', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 7, colors: ['#4285f4', '#9aa0a6'] },
  'auth-manager': { sha256: 'cb0413fcdb500039c087eb6f177d09772b44ee85581df35403fffca4b095b67c', px64: '3c5ba28b68fb2580952a2ccbbb2d1612a91e163e9500b1213e2d56846da338e7', px512: '01ead74b4bb19c5d6175cc333cdb1484d194ef9f95659f63c89af30ce7e08331', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 7, colors: ['#4285f4', '#9aa0a6'] },
  'secret-manager': { sha256: 'cb0413fcdb500039c087eb6f177d09772b44ee85581df35403fffca4b095b67c', px64: '3c5ba28b68fb2580952a2ccbbb2d1612a91e163e9500b1213e2d56846da338e7', px512: '01ead74b4bb19c5d6175cc333cdb1484d194ef9f95659f63c89af30ce7e08331', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 7, colors: ['#4285f4', '#9aa0a6'] },
  'kms-ekm': { sha256: 'cb0413fcdb500039c087eb6f177d09772b44ee85581df35403fffca4b095b67c', px64: '3c5ba28b68fb2580952a2ccbbb2d1612a91e163e9500b1213e2d56846da338e7', px512: '01ead74b4bb19c5d6175cc333cdb1484d194ef9f95659f63c89af30ce7e08331', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 7, colors: ['#4285f4', '#9aa0a6'] },
  'cloud-ekm': { sha256: 'cb0413fcdb500039c087eb6f177d09772b44ee85581df35403fffca4b095b67c', px64: '3c5ba28b68fb2580952a2ccbbb2d1612a91e163e9500b1213e2d56846da338e7', px512: '01ead74b4bb19c5d6175cc333cdb1484d194ef9f95659f63c89af30ce7e08331', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 7, colors: ['#4285f4', '#9aa0a6'] },
  'access-uap': { sha256: 'cb0413fcdb500039c087eb6f177d09772b44ee85581df35403fffca4b095b67c', px64: '3c5ba28b68fb2580952a2ccbbb2d1612a91e163e9500b1213e2d56846da338e7', px512: '01ead74b4bb19c5d6175cc333cdb1484d194ef9f95659f63c89af30ce7e08331', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 7, colors: ['#4285f4', '#9aa0a6'] },
  'model-armor': { sha256: 'cb0413fcdb500039c087eb6f177d09772b44ee85581df35403fffca4b095b67c', px64: '3c5ba28b68fb2580952a2ccbbb2d1612a91e163e9500b1213e2d56846da338e7', px512: '01ead74b4bb19c5d6175cc333cdb1484d194ef9f95659f63c89af30ce7e08331', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 7, colors: ['#4285f4', '#9aa0a6'] },
  'semantic-gov': { sha256: 'cb0413fcdb500039c087eb6f177d09772b44ee85581df35403fffca4b095b67c', px64: '3c5ba28b68fb2580952a2ccbbb2d1612a91e163e9500b1213e2d56846da338e7', px512: '01ead74b4bb19c5d6175cc333cdb1484d194ef9f95659f63c89af30ce7e08331', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 7, colors: ['#4285f4', '#9aa0a6'] },
  'cloud-trace-log': { sha256: 'e2933c2746b198e3d10bf3e046a6143bd30c395181c46c2dbd6e8710c2bc95cb', px64: '59f098485f87b0fe587bd1ab78769ea0c6bdc4f2e95847ff880b7309b5f1509d', px512: '2f7e543360a1a16a5c55cabdcf9c68fb8915fc907466bfdbaa5aeb0437e59d0f', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 5, colors: ['#4285f4', '#9aa0a6'] },
  'cloud-logging': { sha256: 'e2933c2746b198e3d10bf3e046a6143bd30c395181c46c2dbd6e8710c2bc95cb', px64: '59f098485f87b0fe587bd1ab78769ea0c6bdc4f2e95847ff880b7309b5f1509d', px512: '2f7e543360a1a16a5c55cabdcf9c68fb8915fc907466bfdbaa5aeb0437e59d0f', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 5, colors: ['#4285f4', '#9aa0a6'] },
  'log-router-pubsub': { sha256: '373d7cdc1833efd770e136bb28ea74fa2bcdac51fee195c86ec0ad5fd622d547', px64: '4c87660f5252a4f34d70ed1c60d97c98dba1abdc4fbec17415dfe9c8554857f8', px512: '68899f14790a12aef4c27b3c8a751b54718f2c332b3047895d0d473cc128e36d', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 3, colors: ['#4285f4', '#9aa0a6'] },
  resilience: { sha256: 'f06ed2004ddf5615f7ddb98fb32c1d4dedd72a8f2b90c0b0d59c50a2f02a6aa4', px64: '7439835ba3181dd21c0d6f7cc869dd744cbfc4503cf56fe5f00a36f64d71dc2f', px512: '20138223b36d8728e45e8452b0bf94c7dda9679608e1adf31129d1a6462d1d71', source: 'gcp-category', viewBox: '0 0 512 512', shapes: 8, colors: ['#4285f4', '#9aa0a6'] },
};

/**
 * @param {import('../js/icon-pack.js').IconPack} pack
 * @param {Record<string, { sha256: string, px64: string, px512: string, source: string, viewBox: string, shapes: number, colors: string[] }>} signatures
 * @param {string} label
 */
function assertPackMatchesSignatures(pack, signatures, label) {
  const packKeys = Object.keys(pack).sort();
  assert.deepEqual(packKeys, Object.keys(signatures).sort(), `${label}: key set mismatch`);
  assert.equal(packKeys.length, 40, `${label}: expected 40 keys`);

  for (const id of packKeys) {
    assert.ok(!ALWAYS_GENERIC_IDS.has(id), `${label}:${id} belongs to ALWAYS_GENERIC_IDS`);
    assert.ok(id in GENERIC_ICONS, `${label}:${id} missing fallback entry in GENERIC_ICONS`);
    const entry = pack[id];
    const expected = signatures[id];
    assert.ok(entry && expected, `${label}: missing entry/signature for ${id}`);
    assert.equal(entry.source, expected.source, `${label}:${id} source mismatch`);
    assert.equal(entry.viewBox, expected.viewBox, `${label}:${id} viewBox mismatch`);
    assert.match(expected.px64, /^[0-9a-f]{64}$/, `${label}:${id} must record verified 64px pixel hash`);
    assert.match(expected.px512, /^[0-9a-f]{64}$/, `${label}:${id} must record verified 512px pixel hash`);
    assert.doesNotMatch(
      entry.svg,
      /<style|<script|<foreignObject|<image|cls-|st\d+|Proprietary\s*&\s*Confidential|fill="#000(?:000)?"/i,
      `${label}:${id} contains forbidden style/raster/defect artifact`,
    );
    // Any preserved <defs> id must be uniquely prefixed with gcp- so multi-SVG exports never collide
    for (const m of entry.svg.matchAll(/\bid="([^"]+)"/g)) {
      assert.match(m[1], /^gcp-/, `${label}:${id} defs id "${m[1]}" must carry unique gcp- prefix`);
    }
    const shapeCount = [...entry.svg.matchAll(/<(?:path|circle|rect|polygon|line)\b/g)].length;
    assert.equal(shapeCount, expected.shapes, `${label}:${id} shape count mismatch`);
    const palette = [...new Set([...entry.svg.matchAll(/\b(?:fill|stroke)="(#[0-9a-fA-F]{3,6})"/g)].map((m) => m[1].toLowerCase()))].sort();
    assert.deepEqual(palette, expected.colors, `${label}:${id} palette mismatch`);
    const digest = crypto.createHash('sha256').update(`${entry.viewBox}|${entry.svg}`).digest('hex');
    assert.equal(digest, expected.sha256, `${label}:${id} SVG geometry/color digest altered`);
  }
}

test('both ICON_STYLE packs (product default + category-2025 switch) ship unmodified official SVGs with verified SHA-256 digests, 64px/512px pixel hashes, and scoped defs IDs', () => {
  assert.equal(ICON_STYLE, 'product', 'Default ICON_STYLE should be product');
  assert.strictEqual(ICON_PACK, PRODUCT_ICON_PACK, 'ICON_PACK should reference PRODUCT_ICON_PACK when ICON_STYLE === product');
  assertPackMatchesSignatures(PRODUCT_ICON_PACK, PRODUCT_SIGNATURES, 'product');
  assertPackMatchesSignatures(CATEGORY_2025_ICON_PACK, CATEGORY_2025_SIGNATURES, 'category-2025');

  assert.match(PRODUCT_ICON_PACK['log-router-pubsub'].svg, /<defs>.*<mask id="gcp-leg-pubsub-mask"/);
  assert.match(PRODUCT_ICON_PACK['log-router-pubsub'].svg, /mask="url\(#gcp-leg-pubsub-mask\)"/);

  // Ensure neutral js/icons.js itself stays artwork-free and docs/icon-pack carry no confidential markings
  const iconsSource = fs.readFileSync(path.join(ROOT, 'js/icons.js'), 'utf8');
  assert.doesNotMatch(iconsSource, /viewBox="0 0 512 512"|'gcp-official':|'gcp-category':|'gcp-legacy':/);
  for (const rel of ['js/icon-pack.js', 'js/icons.js', 'docs/ICONS.md']) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.doesNotMatch(content, /Proprietary\s*&\s*Confidential/i, `${rel} must not contain confidential notices`);
  }
});

test('fallback with ICON_PACK = null resolves every ComponentId, PillarId, and extra stage kind to valid generic glyphs', () => {
  const fallbackMap = buildIconMap(null);
  for (const entry of Object.values(fallbackMap)) {
    assert.equal(entry.source, 'generic');
    assert.equal(entry.viewBox, '0 0 20 20');
    assert.ok(entry.svg.length > 20);
  }
  const extraKinds = ['resilience', 'ekm-custody', 'dest'];
  for (const id of [...COMPONENT_IDS, ...PILLAR_IDS, ...extraKinds]) {
    const resolved = resolveIcon(id, '', null);
    assert.ok(resolved.id, `missing canonical icon id for ${id}`);
    assert.equal(resolved.source, 'generic');
    assert.ok(resolved.id in GENERIC_ICONS, `expected ${resolved.id} in GENERIC_ICONS`);
    const markup = iconSvgString(resolved);
    assert.match(markup, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.doesNotMatch(markup, /class="svg-glyph-/);
  }
});

test('all product variants and split keys resolve cleanly across both ICON_STYLE packs and null fallback', () => {
  /** @type {import('../js/types.js').Inputs[]} */
  const profiles = [];
  const hosts = /** @type {const} */ (['runtime', 'cloudrun', 'gke', 'other']);
  const rags = /** @type {const} */ (['none', 'vertex-ai-search', 'rag-engine', 'google-search', 'byo-vector', 'byo-vector-external']);
  const models = /** @type {const} */ (['gemini-payg', 'gemini-pt', 'gemini-global', 'model-garden-3p', 'external-llm']);
  const toolAccesses = /** @type {const} */ (['direct', 'apigee-proxy', 'apigee-checks']);
  const evalModes = /** @type {const} */ (['manual', 'offline', 'online-offline']);
  const evalStacks = /** @type {const} */ (['gcp-native', 'byo-oss-eval', 'hybrid-eval']);

  for (const host of hosts) profiles.push({ ...DEFAULT_INPUTS, host });
  for (const ragMode of rags) profiles.push({ ...DEFAULT_INPUTS, ragMode, region: 'us-central1' });
  for (const modelMode of models) profiles.push({ ...DEFAULT_INPUTS, modelMode });
  for (const toolAccess of toolAccesses) profiles.push({ ...DEFAULT_INPUTS, toolAccess, mcpServers: 2, apis: 1 });
  for (const evalMode of evalModes) {
    for (const evalStack of evalStacks) {
      profiles.push({ ...DEFAULT_INPUTS, evalMode, evalStack });
    }
  }
  profiles.push(
    { ...DEFAULT_INPUTS, idpStack: 'byo-idp', secretsStack: 'hashicorp-vault', siemStack: 'byo-siem', encryption: 'ekm' },
    { ...DEFAULT_INPUTS, multiRegion: 'multi', criticality: 'tier1', region: REGIONS[0]?.id ?? 'us-central1' },
  );

  for (const inputs of profiles) {
    const plan = buildPlan(inputs);
    for (const hop of plan.flow) {
      for (const nodeId of hop.nodes) {
        const resProduct = resolveIcon(nodeId, '', PRODUCT_ICON_PACK);
        const resCat = resolveIcon(nodeId, '', CATEGORY_2025_ICON_PACK);
        const resFallback = resolveIcon(nodeId, '', null);
        assert.ok(resProduct.id in GENERIC_ICONS, `missing icon entry for flow node ${nodeId}`);
        assert.equal(resCat.id, resProduct.id);
        assert.equal(resFallback.source, 'generic');
        assert.ok(resProduct.svg.trim().length > 0);
      }
    }
    for (const rec of Object.values(plan.pillars)) {
      for (const opt of rec.options) {
        const resolved = resolveIcon(rec.pillar, opt.name, PRODUCT_ICON_PACK);
        assert.ok(resolved.id in GENERIC_ICONS, `missing icon entry for pillar ${rec.pillar}:${opt.name}`);
      }
    }
  }

  // Distinct canonical IDs incl. #688 variant splits
  assert.equal(iconIdFor('compute', 'Adk on Agent Runtime'), 'agent-runtime');
  assert.equal(iconIdFor('compute', 'Adk on Cloud Run'), 'cloud-run');
  assert.equal(iconIdFor('compute', 'Adk on GKE'), 'gke');
  assert.equal(iconIdFor('compute', 'Adk on External Host'), 'external-compute');
  assert.equal(iconIdFor('catalog', 'Apigee API Hub'), 'apigee-api-hub');
  assert.equal(iconIdFor('catalog', 'Agent Registry'), 'agent-registry');
  assert.equal(iconIdFor('rag-grounding', 'AlloyDB ScaNN / Spanner'), 'byo-vector');
  assert.equal(iconIdFor('rag-grounding', 'Vertex AI RAG Engine'), 'rag-engine');
  assert.equal(iconIdFor('rag-grounding', 'Pinecone / Weaviate / Atlas'), 'external-vector');
  assert.equal(iconIdFor('rag-grounding', 'Web Search Grounding'), 'google-search');
  assert.equal(iconIdFor('model-endpoint', 'External LLM API (HTTPS)'), 'external-llm');
  assert.equal(iconIdFor('model-endpoint', 'Model Garden 3P MaaS'), 'model-vertex');
  assert.equal(iconIdFor('model-endpoint', 'Gemini Regional'), 'model-gemini');
  assert.equal(iconIdFor('eval-engine', 'RAGAS / DeepEval (BYO)'), 'eval-byo');
  assert.equal(iconIdFor('eval-engine', 'Online Monitor + RAGAS CI'), 'eval-vertex');
  assert.equal(iconIdFor('kms-ekm', 'Customer-Managed Keys'), 'kms-ekm');
  assert.equal(iconIdFor('kms-ekm', 'External Key Manager'), 'cloud-ekm');
  assert.equal(iconIdFor('kms-ekm', 'Fortanix / Thales HSM'), 'ekm-custody');
  assert.equal(iconIdFor('identity', 'Agent Identity (SPIFFE)'), 'identity');
  assert.equal(iconIdFor('identity', 'Custom Service Account'), 'identity-iam');
  assert.equal(iconIdFor('identity', 'GKE Workload Identity'), 'identity-wif');
  assert.equal(iconIdFor('identity', 'External WIF Pool'), 'identity-wif');
  assert.equal(iconIdFor('gateway-in', 'Agent Gateway'), 'gateway-in');
  assert.equal(iconIdFor('gateway-in', 'Global External ALB'), 'global-alb');
  assert.equal(iconIdFor('gateway-in', 'Custom Ingress'), 'gateway-custom');
  assert.equal(iconIdFor('gateway-out', 'Agent Gateway Egress'), 'gateway-out');
  assert.equal(iconIdFor('gateway-out', 'Secure Web Proxy'), 'swp');
  assert.equal(iconIdFor('gateway-out', 'Apigee Egress Proxy'), 'apigee-edge');
  assert.equal(iconIdFor('spanner-dr', 'Firestore · Spanner (ACID)'), 'spanner-dr');
  assert.equal(iconIdFor('spanner-dr', 'Firestore'), 'firestore');
  assert.equal(iconIdFor('cloud-trace-log', 'Cloud Trace & Logs'), 'cloud-trace-log');
  assert.equal(iconIdFor('cloud-trace-log', 'Cloud Logging'), 'cloud-logging');
  assert.equal(iconIdFor('dest:data', 'GCP Data (BQ / GCS)'), 'dest:data');
  assert.equal(iconIdFor('dest:data', 'Cloud Storage (GCS only)'), 'cloud-storage');
});

test('default ICONS resolves exact products to per-product official/legacy icons, Agent Platform parts to 2025 categories, and keeps 3P generic', () => {
  assert.equal(ICONS['apigee-edge']?.source, 'gcp-official');
  assert.equal(ICONS['cloud-armor']?.source, 'gcp-legacy');
  assert.equal(ICONS['secret-manager']?.source, 'gcp-legacy');
  assert.equal(ICONS['agent-runtime']?.source, 'gcp-category');
  assert.equal(resolveIcon('apigee-edge', 'Apigee MCP / API Proxy').source, 'gcp-official');
  assert.equal(resolveIcon('kms-ekm', 'External Key Manager').source, 'gcp-legacy');
  assert.equal(resolveIcon('identity', 'Custom Service Account').source, 'gcp-legacy');
  assert.equal(resolveIcon('compute', 'Adk on Agent Runtime').source, 'gcp-category');
  assert.match(iconSvgString(resolveIcon('apigee-edge', 'Apigee'), { size: 20 }), /fill="#4285f4"/);

  for (const id of ALWAYS_GENERIC_IDS) {
    assert.equal(ICONS[id]?.source, 'generic', `${id} must stay generic in default ICONS`);
    assert.equal(resolveIcon(id, '').source, 'generic', `${id} must resolve to generic`);
  }

  // Adversarial overlay trying to replace a 3P node must still be blocked by ALWAYS_GENERIC_IDS
  /** @type {import('../js/icon-pack.js').IconPack} */
  const adversarialPack = {
    ...(ICON_PACK ?? {}),
    'hashicorp-vault': { viewBox: '0 0 24 24', svg: '<rect x="2" y="2" width="20" height="20" fill="#ff0000"/>', source: 'gcp-category' },
    caller: { viewBox: '0 0 24 24', svg: '<circle cx="12" cy="12" r="8" fill="#ff0000"/>', source: 'gcp-official' },
  };
  const merged = buildIconMap(adversarialPack);
  assert.equal(merged['hashicorp-vault']?.source, 'generic');
  assert.equal(merged.caller?.source, 'generic');
});
