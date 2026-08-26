export const VERIFIED_DSH_BASELINE = '0.1.0-rc.6';

function parseVersion(value) {
  const match = String(value || '').match(/(?:^|\s|v)(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] || null
  };
}

function rcNumber(prerelease) {
  const match = String(prerelease || '').match(/^rc\.(\d+)$/i);
  return match ? Number(match[1]) : null;
}

/**
 * DSH is still a developer preview, so compatibility information is guidance
 * rather than a hard gate. OpenManager only calls an installation "verified"
 * when it matches the version used by the integration tests.
 */
export function evaluateDshCompatibility(value) {
  const detected = parseVersion(value);
  const baseline = parseVersion(VERIFIED_DSH_BASELINE);
  if (!detected) {
    return {
      state: 'unknown',
      verified: false,
      baseline: VERIFIED_DSH_BASELINE,
      message: '无法识别版本；可以继续使用，遇到问题时请重新运行诊断。'
    };
  }

  const sameReleaseLine = detected.major === baseline.major && detected.minor === baseline.minor;
  if (!sameReleaseLine) {
    return {
      state: 'untested',
      verified: false,
      baseline: VERIFIED_DSH_BASELINE,
      message: `当前版本不在已验证的 0.1.x 预览线；已验证基线为 ${VERIFIED_DSH_BASELINE}。`
    };
  }

  const detectedRc = rcNumber(detected.prerelease);
  const baselineRc = rcNumber(baseline.prerelease);
  const isBaseline = detected.patch === baseline.patch && detectedRc === baselineRc;
  if (isBaseline) {
    return {
      state: 'verified',
      verified: true,
      baseline: VERIFIED_DSH_BASELINE,
      message: '与 OpenManager 当前验证基线一致。'
    };
  }

  const olderPreview = detected.patch < baseline.patch
    || (detected.patch === baseline.patch && detectedRc !== null && detectedRc < baselineRc);
  if (olderPreview) {
    return {
      state: 'older',
      verified: false,
      baseline: VERIFIED_DSH_BASELINE,
      message: `版本早于已验证基线 ${VERIFIED_DSH_BASELINE}，建议升级后重新安装插件。`
    };
  }

  return {
    state: 'newer',
    verified: false,
    baseline: VERIFIED_DSH_BASELINE,
    message: `这是比 ${VERIFIED_DSH_BASELINE} 更新的预览版本；核心接口可继续尝试，但尚未完成完整验收。`
  };
}
