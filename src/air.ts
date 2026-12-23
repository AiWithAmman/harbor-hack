import * as THREE from 'three';

/*
 * Air and light that every surface shares: mist that lies low over the water and lawns, and a thin rim of light
 * on edges seen against the sky. Both are added to the three.js shader parts, so all materials get them.
 */

/** Read by reference in every material. */
export const mist = { color: new THREE.Color(), sun: new THREE.Vector3(0, 1, 0), glow: new THREE.Color(), thick: 0, time: 0 };

export const mistGLSL = `
  struct Mist { vec3 color; vec3 sun; vec3 glow; float thick; float time; };
  uniform Mist mist;
  // looks at the layer in four places at once: thick at the ground, thin above, with banks that drift downwind
  vec3 throughMist(vec3 color, vec3 spot) {
    vec3 ray = spot - cameraPosition; float far = length(ray), rise = abs(ray.y) < 0.01 ? 0.01 : ray.y, top = clamp((24.0 - cameraPosition.y) / rise, 0.0, 1.0);
    vec2 part = cameraPosition.y > 24.0 ? vec2(spot.y > 24.0 ? 1.0 : top, 1.0) : vec2(0.0, spot.y > 24.0 ? top : 1.0);
    vec4 k = mix(vec4(part.x), vec4(part.y), vec4(0.125, 0.375, 0.625, 0.875)), y = cameraPosition.y + ray.y * k;
    vec4 u = cameraPosition.x + ray.x * k - 1.6 * mist.time, w = cameraPosition.z + ray.z * k + 0.36 * mist.time;
    vec4 bank = 0.5 + 0.28 * sin(u * 0.031 + 1.7 * sin(w * 0.021)) + 0.22 * sin(w * 0.057 + 1.3 * sin(u * 0.043) + y * 0.2);
    float sum = dot(exp(-max(y, 0.0) / 6.5) * bank, vec4(0.25));
    float amount = min(0.55, 1.0 - exp(-mist.thick * sum * (part.y - part.x) * min(far, 600.0))) * step(0.0, cameraPosition.y);
    return mix(color, mist.color + mist.glow * pow(max(0.0, dot(ray / far, mist.sun)), 5.0), amount);
  }`;

const chunk = THREE.ShaderChunk as Record<string, string>;
chunk.fog_pars_vertex += '\n#ifdef USE_FOG\nvarying vec3 vFogAt;\n#endif\n';
chunk.fog_vertex += '\n#ifdef USE_FOG\nvFogAt = transpose(mat3(viewMatrix)) * mvPosition.xyz + cameraPosition;\n#endif\n';
chunk.fog_pars_fragment += `\n#ifdef USE_FOG\nvarying vec3 vFogAt;\n${mistGLSL}\n#endif\n`;
chunk.fog_fragment = `#ifdef USE_FOG\ngl_FragColor.rgb = throughMist(gl_FragColor.rgb, vFogAt);\n#endif\n${chunk.fog_fragment}`;
for (const shader of Object.values(THREE.ShaderLib)) if ('fogColor' in shader.uniforms) shader.uniforms.mist = { value: mist };

// Fresnel rim: the closer a surface turns to edge-on, the more sky and low sun slips around it. Level ground is left out.
chunk.lights_fragment_end += `
  {
    float edge = pow(1.0 - min(1.0, abs(dot(geometryNormal, geometryViewDir))), 4.0) * (1.0 - smoothstep(0.35, 0.8, abs(inverseTransformDirection(geometryNormal, viewMatrix).y)));
    vec3 rim = ambientLightColor * 0.15;
    #if NUM_HEMI_LIGHTS > 0
    rim += hemisphereLights[0].skyColor * 0.3;
    #endif
    #if NUM_DIR_LIGHTS > 0
    rim += directionalLights[0].color * 0.2 * pow(max(0.0, dot(-geometryViewDir, directionalLights[0].direction)), 1.5);
    #endif
    totalEmissiveRadiance += edge * rim * (0.35 + diffuseColor.rgb);
  }`;

/** The bright net that rippled water throws: folded waves, brightest where they cross. */
export const causticGLSL = `
  float caustic(vec2 p, float t) {
    float c = 0.0; vec2 q = p;
    for (int i = 0; i < 3; i++) {
      q = mat2(0.80, 0.60, -0.60, 0.80) * q * 1.27 + 0.75 * sin(q.yx * 1.1 + t * (0.9 + 0.25 * float(i)) + float(i) * 1.9);
      c += 1.0 - abs(sin(q.x) * 0.55 + cos(q.y) * 0.55);
    }
    return pow(clamp(c / 3.0, 0.0, 1.0), 5.0) * 2.4;
  }`;
