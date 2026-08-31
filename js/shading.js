import * as THREE from 'three';

/**
 * Flat / Gouraud / Phong shading — Assessment 4 / Part 2.
 *
 * Three.js only ships physically-based materials, and in r185 even
 * `MeshLambertMaterial` evaluates its lighting in the *fragment* stage, so none
 * of the built-in materials is genuinely Gouraud shaded. To demonstrate the
 * three classic shading models honestly, this module builds one custom GLSL
 * `ShaderMaterial` family that implements all three and switches between them
 * with a `#define`:
 *
 *   SHADING_FLAT     face normal recovered per fragment from screen-space
 *                    derivatives of the view position -> every triangle is a
 *                    single constant-normal facet.
 *   SHADING_GOURAUD  lighting solved once per VERTEX and the resulting
 *                    diffuse/specular terms interpolated across the triangle.
 *   SHADING_PHONG    normal interpolated across the triangle and the lighting
 *                    solved per FRAGMENT (Blinn-Phong specular).
 *
 * The materials are real scene lights consumers: `lights: true` plus
 * `#include <lights_pars_begin>` gives us Three.js's own light uniform blocks
 * (`directionalLights[]`, `pointLights[]`, `spotLights[]`, `ambientLightColor`)
 * and helpers (`getPointLightInfo`, `getSpotAttenuation`, ...). All lighting
 * maths is therefore done in VIEW space, because that is the space Three.js
 * uploads its light positions/directions in.
 *
 * The same shader also carries the three mapping techniques so that every
 * surface behaves consistently:
 *   - texture mapping     `uMap`        (diffuse / albedo)
 *   - normal mapping      `uNormalMap`  (derivative TBN, no tangent attribute)
 *   - environment mapping `uEnvMap`     (cube reflection + Fresnel)
 */

export const SHADING = {
  FLAT: 'flat',
  GOURAUD: 'gouraud',
  PHONG: 'phong',
};

export const MAPPING = {
  ALL: 'all',
  NO_NORMAL: 'no-normal',
  NO_ENV: 'no-env',
  DIFFUSE_ONLY: 'diffuse',
};

// Every material built here, so the toggles can update them all at once.
const registry = [];

let overrideMode = null;         // null = each material uses its assigned model
let mappingMode = MAPPING.ALL;
let sharedEnvMap = null;

/* ======================================================================
 * GLSL
 * ==================================================================== */

/**
 * Light accumulation, shared verbatim by the vertex (Gouraud) and fragment
 * (Flat / Phong) stages. Everything is in view space.
 *
 * Returns Lambert diffuse irradiance in `diff` (ambient included) and a
 * Blinn-Phong specular term in `spec`.
 */
const LIGHT_ACCUMULATION = /* glsl */ `
  void accumulateLighting(
    const in vec3 N,            // unit surface normal   (view space)
    const in vec3 P,            // surface position      (view space)
    const in float shininess,
    out vec3 diff,
    out vec3 spec
  ) {
    vec3 V = normalize( -P );   // surface -> eye (the eye sits at the origin)
    diff = ambientLightColor;
    spec = vec3( 0.0 );

    IncidentLight light;

    // ---- Directional lights: the Sun and the rim fill ----
    #if NUM_DIR_LIGHTS > 0
      for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
        getDirectionalLightInfo( directionalLights[ i ], light );
        float dotNL = saturate( dot( N, light.direction ) );
        diff += light.color * dotNL;
        vec3 H = normalize( light.direction + V );
        spec += light.color * pow( saturate( dot( N, H ) ), shininess ) * step( 0.0001, dotNL );
      }
    #endif

    // ---- Point lights: docking-bay lamps and habitat windows ----
    #if NUM_POINT_LIGHTS > 0
      for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
        getPointLightInfo( pointLights[ i ], P, light );
        float dotNL = saturate( dot( N, light.direction ) );
        diff += light.color * dotNL;
        vec3 H = normalize( light.direction + V );
        spec += light.color * pow( saturate( dot( N, H ) ), shininess ) * step( 0.0001, dotNL );
      }
    #endif

    // ---- Spotlights: docking guidance and the rotating searchlight ----
    #if NUM_SPOT_LIGHTS > 0
      for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
        getSpotLightInfo( spotLights[ i ], P, light );
        float dotNL = saturate( dot( N, light.direction ) );
        diff += light.color * dotNL;
        vec3 H = normalize( light.direction + V );
        spec += light.color * pow( saturate( dot( N, H ) ), shininess ) * step( 0.0001, dotNL );
      }
    #endif
  }
`;

const VERTEX_SHADER = /* glsl */ `
  #include <common>
  #include <lights_pars_begin>

  uniform vec2 uUvScale;
  uniform float uShininess;

  varying vec2 vUv;
  varying vec3 vViewPos;       // fragment position, view space
  varying vec3 vViewNormal;    // interpolated normal, view space
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  #ifdef SHADING_GOURAUD
    // Gouraud: the lighting *terms* are what gets interpolated. The diffuse
    // texture is still sampled per fragment and multiplied in there, so
    // texture mapping keeps working under this model.
    varying vec3 vGouraudDiffuse;
    varying vec3 vGouraudSpecular;
  #endif

  ${LIGHT_ACCUMULATION}

  void main() {
    vUv = uv * uUvScale;

    vec3 viewNormal = normalize( normalMatrix * normal );
    vec4 viewPos4 = modelViewMatrix * vec4( position, 1.0 );
    vec4 worldPos4 = modelMatrix * vec4( position, 1.0 );

    vViewNormal = viewNormal;
    vViewPos = viewPos4.xyz;
    vWorldPos = worldPos4.xyz;
    vWorldNormal = normalize( mat3( modelMatrix ) * normal );

    #ifdef SHADING_GOURAUD
      accumulateLighting( viewNormal, viewPos4.xyz, uShininess, vGouraudDiffuse, vGouraudSpecular );
    #endif

    gl_Position = projectionMatrix * viewPos4;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  #include <common>
  #include <lights_pars_begin>
  // NOTE: <tonemapping_pars_fragment> and <colorspace_pars_fragment> are NOT
  // included here. Three.js already injects both into the fragment prefix of
  // every non-raw ShaderMaterial, so including them again is a redefinition
  // error. Only the statement-level chunks at the end of main() are ours.

  uniform vec3 uDiffuse;
  uniform vec3 uSpecular;
  uniform vec3 uEmissive;
  uniform float uEmissiveIntensity;
  uniform float uShininess;
  uniform float uOpacity;
  uniform float uReflectivity;
  uniform float uNormalScale;
  uniform vec2 uUvScale;

  #ifdef USE_DIFFUSE_MAP
    uniform sampler2D uMap;
  #endif
  #ifdef USE_NORMAL_MAP
    uniform sampler2D uNormalMap;
  #endif
  #ifdef USE_ROUGHNESS_MAP
    uniform sampler2D uRoughnessMap;
  #endif
  #ifdef USE_ENV_MAP
    uniform samplerCube uEnvMap;
  #endif

  varying vec2 vUv;
  varying vec3 vViewPos;
  varying vec3 vViewNormal;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  #ifdef SHADING_GOURAUD
    varying vec3 vGouraudDiffuse;
    varying vec3 vGouraudSpecular;
  #endif

  ${LIGHT_ACCUMULATION}

  #ifdef USE_NORMAL_MAP
    /**
     * Tangent frame reconstructed from screen-space derivatives, so no tangent
     * vertex attribute is needed. (The classic "normal mapping without
     * precomputed tangents" method.)
     */
    vec3 perturbNormal( vec3 N, vec3 P, vec2 uv, vec3 mapN ) {
      vec3 dPdx = dFdx( P );
      vec3 dPdy = dFdy( P );
      vec2 dUVdx = dFdx( uv );
      vec2 dUVdy = dFdy( uv );

      vec3 T = dPdx * dUVdy.y - dPdy * dUVdx.y;
      if ( dot( T, T ) < 1e-12 ) return N;    // degenerate UVs -> leave it alone
      T = normalize( T - N * dot( N, T ) );   // Gram-Schmidt against the normal
      vec3 B = normalize( cross( N, T ) );
      return normalize( mat3( T, B, N ) * mapN );
    }
  #endif

  /** Geometric face normal of the current triangle, from view-space derivatives. */
  vec3 faceNormal( vec3 P, vec3 smoothN ) {
    vec3 fn = normalize( cross( dFdx( P ), dFdy( P ) ) );
    // Derivative winding can invert the result; align it with the smooth normal.
    return fn * ( dot( fn, smoothN ) < 0.0 ? -1.0 : 1.0 );
  }

  void main() {
    // ---------------- Texture mapping ----------------
    vec3 albedo = uDiffuse;
    #ifdef USE_DIFFUSE_MAP
      albedo *= texture2D( uMap, vUv ).rgb;
    #endif

    float shininess = uShininess;
    float specMask = 1.0;
    #ifdef USE_ROUGHNESS_MAP
      float rough = texture2D( uRoughnessMap, vUv ).g;
      shininess = mix( uShininess, max( uShininess * 0.12, 2.0 ), rough );
      specMask = 1.0 - rough * 0.65;
    #endif

    // ---------------- Normals per shading model ----------------
    vec3 smoothN = normalize( vViewNormal );
    if ( ! gl_FrontFacing ) smoothN = -smoothN;   // double-sided solar panels

    vec3 N = smoothN;
    vec3 worldN = normalize( vWorldNormal );
    if ( ! gl_FrontFacing ) worldN = -worldN;

    #ifdef SHADING_FLAT
      // Constant normal across the whole triangle -> visible facets.
      N = faceNormal( vViewPos, smoothN );
      worldN = faceNormal( vWorldPos, worldN );
    #endif

    #if defined( USE_NORMAL_MAP ) && defined( SHADING_PHONG )
      // Normal mapping is a per-fragment technique, so it only applies to the
      // per-fragment model. Under Flat the face normal deliberately wins, and
      // under Gouraud the lighting is already resolved by the time we get here
      // -- that difference is itself part of the comparison.
      vec3 mapN = texture2D( uNormalMap, vUv ).xyz * 2.0 - 1.0;
      mapN.xy *= uNormalScale;
      N = perturbNormal( N, vViewPos, vUv, normalize( mapN ) );
    #endif

    // ---------------- Lighting ----------------
    vec3 diff;
    vec3 spec;
    #ifdef SHADING_GOURAUD
      // Already solved per vertex; just take the interpolated result.
      diff = vGouraudDiffuse;
      spec = vGouraudSpecular;
    #else
      accumulateLighting( N, vViewPos, shininess, diff, spec );
    #endif

    vec3 color = albedo * diff + uSpecular * spec * specMask;

    // ---------------- Environment mapping ----------------
    #ifdef USE_ENV_MAP
      vec3 I = normalize( vWorldPos - cameraPosition );
      vec3 R = reflect( I, worldN );
      // Three.js flips X for cube reflection maps; match that convention.
      vec3 envColor = textureCube( uEnvMap, vec3( -R.x, R.y, R.z ) ).rgb;
      vec3 V = normalize( -vViewPos );
      float fresnel = 0.30 + 0.70 * pow( 1.0 - saturate( dot( N, V ) ), 4.0 );
      color = mix( color, envColor * mix( vec3( 1.0 ), albedo, 0.55 ), saturate( uReflectivity * fresnel ) * specMask );
    #endif

    // ---------------- Emissive (beacons, collars, portholes, thrusters) ----
    color += uEmissive * uEmissiveIntensity;

    gl_FragColor = vec4( color, uOpacity );

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/* ======================================================================
 * Material factory
 * ==================================================================== */

const MODE_DEFINE = {
  [SHADING.FLAT]: 'SHADING_FLAT',
  [SHADING.GOURAUD]: 'SHADING_GOURAUD',
  [SHADING.PHONG]: 'SHADING_PHONG',
};

/**
 * Build one lit surface material.
 *
 * @param {object}  o
 * @param {string}  o.mode         SHADING.FLAT | GOURAUD | PHONG (the model this
 *                                 surface is *assigned* in the rubric)
 * @param {number}  o.color        base diffuse colour
 * @param {number}  o.specular     specular tint
 * @param {number}  o.shininess    Blinn-Phong exponent
 * @param {number}  o.emissive     self-illumination colour
 * @param {number}  o.reflectivity 0 = matte, 1 = mirror (environment mapping)
 * @param {object}  o.maps         { map, normalMap, roughnessMap } from textures.js
 * @param {number[]} o.uvScale     texture tiling, [u, v]
 */
export function createSurfaceMaterial({
  mode = SHADING.PHONG,
  color = 0xffffff,
  specular = 0x8899aa,
  shininess = 40,
  emissive = 0x000000,
  emissiveIntensity = 1.0,
  reflectivity = 0.0,
  normalScale = 1.0,
  opacity = 1.0,
  maps = null,
  uvScale = [1, 1],
  side = THREE.FrontSide,
  name = '',
} = {}) {
  const map = maps?.map ?? null;
  const normalMap = maps?.normalMap ?? null;
  const roughnessMap = maps?.roughnessMap ?? null;

  // Merge in Three.js's light uniform blocks. Note that the texture uniforms
  // are declared here as null and assigned *after* the merge: UniformsUtils
  // .merge() deep-clones its input and would either duplicate the textures or,
  // for a render-target texture like our cube env map, null it out entirely.
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.lights,
    {
      uDiffuse: { value: new THREE.Color(color) },
      uSpecular: { value: new THREE.Color(specular) },
      uEmissive: { value: new THREE.Color(emissive) },
      uEmissiveIntensity: { value: emissiveIntensity },
      uShininess: { value: shininess },
      uOpacity: { value: opacity },
      uReflectivity: { value: reflectivity },
      uNormalScale: { value: normalScale },
      uUvScale: { value: new THREE.Vector2(uvScale[0], uvScale[1]) },
      uMap: { value: null },
      uNormalMap: { value: null },
      uRoughnessMap: { value: null },
      uEnvMap: { value: null },
    },
  ]);
  uniforms.uMap.value = map;
  uniforms.uNormalMap.value = normalMap;
  uniforms.uRoughnessMap.value = roughnessMap;
  uniforms.uEnvMap.value = sharedEnvMap;

  const material = new THREE.ShaderMaterial({
    name: name || `surface-${mode}`,
    uniforms,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    lights: true,           // -> Three.js populates the light uniform blocks
    transparent: opacity < 1.0,
    side,
    defines: {},
  });

  // What this surface is *assigned* in the rubric, and what it can support.
  material.userData.assignedMode = mode;
  material.userData.hasMap = !!map;
  material.userData.hasNormalMap = !!normalMap;
  material.userData.hasRoughnessMap = !!roughnessMap;
  material.userData.wantsEnvMap = reflectivity > 0.0;

  registry.push(material);
  applyDefines(material);
  return material;
}

/** Recompute one material's `#define` set from the current global toggles. */
function applyDefines(material) {
  const ud = material.userData;
  const mode = overrideMode ?? ud.assignedMode;

  const defines = {};
  defines[MODE_DEFINE[mode]] = '';

  const diffuseOnly = mappingMode === MAPPING.DIFFUSE_ONLY;
  if (ud.hasMap) defines.USE_DIFFUSE_MAP = '';
  if (ud.hasNormalMap && !diffuseOnly && mappingMode !== MAPPING.NO_NORMAL) {
    defines.USE_NORMAL_MAP = '';
  }
  if (ud.hasRoughnessMap && !diffuseOnly) defines.USE_ROUGHNESS_MAP = '';
  if (ud.wantsEnvMap && material.uniforms.uEnvMap.value && !diffuseOnly && mappingMode !== MAPPING.NO_ENV) {
    defines.USE_ENV_MAP = '';
  }

  // Only force a shader recompile when the define set actually changed.
  const before = Object.keys(material.defines).sort().join(',');
  const after = Object.keys(defines).sort().join(',');
  material.defines = defines;
  if (before !== after) material.needsUpdate = true;
}

function refreshAll() {
  for (const m of registry) applyDefines(m);
}

/* ======================================================================
 * Global toggles (driven by the HUD)
 * ==================================================================== */

/**
 * Force every surface onto one shading model so they can be compared directly,
 * or pass `null` to restore each surface's assigned model (flat cargo modules,
 * Gouraud mid-level structures, Phong metallic core and ships).
 */
export function setShadingOverride(mode) {
  overrideMode = mode ?? null;
  refreshAll();
}

export function getShadingOverride() {
  return overrideMode;
}

/** Enable/disable individual mapping techniques, for the documentation demo. */
export function setMappingMode(mode) {
  mappingMode = mode;
  refreshAll();
}

export function getMappingMode() {
  return mappingMode;
}

/** Hand every reflective surface the captured environment cube map. */
export function setEnvMap(cubeTexture) {
  sharedEnvMap = cubeTexture;
  for (const m of registry) m.uniforms.uEnvMap.value = cubeTexture;
  refreshAll();
}

/** All materials created so far (used by the env-map capture pass). */
export function getRegistry() {
  return registry;
}
