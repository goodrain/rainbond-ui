const {
  needsCnbDefaultSelection,
  getCnbSelectableVersions,
  normalizeCnbPolicyVersion,
  resolveCnbPolicyVersion,
  isCnbPolicyVersionSupported,
  createCnbPolicyVersionValidator,
  getCnbArchitectureState,
  createCnbArchitectureValidator
} = require('./cnbVersionPolicy');

describe('CodeBuildConfig CNB version policy helpers', () => {
  it.each([
    ['java', '8', '17'], ['nodejs', '22.22.0', '24.13.0'], ['golang', '1.24', '1.25'],
    ['python', '3.13', '3.14'], ['dotnet', '8.0', '10.0'], ['php', '8.2', '8.3']
  ])('keeps saved %s %s when the later default is %s', (language, saved, next) => {
    ['default', 'user', ''].forEach(source => {
      const policy = { available_versions: [saved, next], allowed_versions: [saved, next],
        visible_versions: [saved, next], runtime_state: 'verified', version_source: source };
      expect(resolveCnbPolicyVersion(language, [saved, next], saved, next, policy)).toBe(saved);
      expect(needsCnbDefaultSelection(language, policy, saved, saved)).toBe(false);
      expect(needsCnbDefaultSelection(language, policy, '', next)).toBe(true);
      expect(needsCnbDefaultSelection(language, policy, '0.0.1', next)).toBe(true);
      expect(needsCnbDefaultSelection(language, policy, '0.0.1', next, true)).toBe(false);
    });
  });
  it('normalizes java patch versions to visible majors', () => {
    expect(normalizeCnbPolicyVersion('java', '17.0.12')).toEqual('17');
    expect(normalizeCnbPolicyVersion('java', '1.8')).toEqual('8');
  });

  it('replaces a retired php selection with the declared default', () => {
    expect(
      resolveCnbPolicyVersion('php', ['8.3', '8.4', '8.5'], '8.2', '8.4')
    ).toEqual('8.4');
  });

  it('keeps normalized go version when the current patch release is still visible', () => {
    expect(
      resolveCnbPolicyVersion('golang', ['1.24', '1.25'], '1.24.7', '1.25')
    ).toEqual('1.24');
  });

  it('replaces a retired java major with the declared default', () => {
    expect(
      resolveCnbPolicyVersion('java', ['17', '21'], '11.0.25', '17')
    ).toEqual('17');
  });
  it('uses a valid declared default for empty or retired selections', () => {
    expect(resolveCnbPolicyVersion('java', ['17', '21'], '', '17')).toEqual('17');
    expect(resolveCnbPolicyVersion('java', [], '13', '17')).toEqual('');
    expect(resolveCnbPolicyVersion('java', [], '', '17')).toEqual('');
  });

  it.each([
    ['java', ['17', '21'], '13', '17'],
    ['python', ['3.13', '3.14'], 'python-3.10.8', '3.13'],
    ['golang', ['1.24', '1.25'], 'go1.23.9', '1.24'],
    ['php', ['8.3', '8.4'], '8.2.5', '8.3'],
    ['dotnet', ['8.0', '10.0'], '6.0.18', '8.0'],
    ['nodejs', ['22.22.0', '24.13.0'], '18.20.8', '22.22.0']
  ])('uses the available default for retired %s versions and allows saving', (language, versions, saved, expected) => {
    const selected = resolveCnbPolicyVersion(language, versions, saved, versions[0]);
    expect(selected).toEqual(expected);
    expect(isCnbPolicyVersionSupported(language, versions, selected)).toBe(true);
    const callback = jest.fn();
    createCnbPolicyVersionValidator(language, versions, 'choose a supported version')({}, selected, callback);
    expect(callback).toHaveBeenCalledWith(undefined);
    createCnbPolicyVersionValidator(language, versions, 'choose a supported version')({}, versions[0], callback);
    expect(callback).toHaveBeenLastCalledWith(undefined);
  });

  it('prefers the same major line when a saved nodejs patch version is retired', () => {
    expect(
      resolveCnbPolicyVersion('nodejs', ['22.22.0', '24.23.0'], '24.13.0', '22.22.0')
    ).toEqual('24.23.0');
  });

  it('does not invent a fallback when the declared default is absent or unavailable', () => {
    expect(resolveCnbPolicyVersion('java', ['17', '21'], '13', '')).toEqual('');
    expect(resolveCnbPolicyVersion('java', ['17', '21'], '13', '25')).toEqual('');
    expect(resolveCnbPolicyVersion('java', ['17', '21'], '21', '25')).toEqual('21');
  });

  it('blocks an empty selection when the environment has no available runtime', () => {
    const callback = jest.fn();
    createCnbPolicyVersionValidator('java', [], 'not available')({}, '', callback);
    expect(callback).toHaveBeenCalledWith('not available');
  });
});


describe('CNB architecture capability', () => {
  it('rejects ARM PHP while preserving the supported version list', () => {
    const runtimePolicy = { supported_architectures: ['amd64'], target_architecture: 'arm64' };
    expect(getCnbArchitectureState(runtimePolicy).unsupported).toBe(true);
    const callback = jest.fn();
    createCnbArchitectureValidator(runtimePolicy, '', 'architecture unsupported')({}, '8.3', callback);
    expect(callback).toHaveBeenCalledWith('architecture unsupported');
  });

  it('allows AMD PHP and normalizes architecture aliases', () => {
    const runtimePolicy = { supported_architectures: ['x86_64'], target_architecture: 'amd64' };
    expect(getCnbArchitectureState(runtimePolicy).unsupported).toBe(false);
    expect(getCnbArchitectureState(runtimePolicy, 'aarch64').unsupported).toBe(true);
    const callback = jest.fn();
    createCnbArchitectureValidator(runtimePolicy, 'amd64', 'unsupported')({}, '8.3', callback);
    expect(callback).toHaveBeenCalledWith(undefined);
  });

  it('keeps old Region responses compatible without claiming known support', () => {
    const state = getCnbArchitectureState({}, 'arm64');
    expect(state.known).toBe(false);
    expect(state.unsupported).toBe(false);
    expect(state.supportedArchitectures).toEqual([]);
  });

  it.each([[], null, 'amd64', ['armv7']])('fails closed for declared invalid capability %p', supported => {
    expect(getCnbArchitectureState({ supported_architectures: supported }, 'arm64').unsupported).toBe(true);
  });
});


describe('CNB administrator allow policy', () => {
  const policy = { available_versions: ['1.26', '1.27'], visible_versions: ['1.26', '1.27'], allowed_versions: ['1.27'], default_version: '1.26' };
  it('never selects an administrator-forbidden default for a retired version', () => {
    const versions = getCnbSelectableVersions(policy);
    expect(versions).toEqual(['1.27']);
    expect(resolveCnbPolicyVersion('golang', versions, '1.25', policy.default_version, policy)).toEqual('');
  });
  it('rejects an available forbidden selection without automatically substituting it', () => {
    const versions = getCnbSelectableVersions(policy);
    const selected = resolveCnbPolicyVersion('golang', versions, '1.26', '1.27', policy);
    expect(selected).toEqual('1.26');
    const callback = jest.fn();
    createCnbPolicyVersionValidator('golang', versions, 'denied')({}, selected, callback);
    expect(callback).toHaveBeenCalledWith('denied');
  });
  it('handles an explicit empty allowed set and stale visible versions', () => {
    expect(getCnbSelectableVersions({ ...policy, allowed_versions: [] })).toEqual([]);
    expect(getCnbSelectableVersions({ ...policy, visible_versions: ['1.25', '1.26', '1.27'], allowed_versions: ['1.25', '1.27'] })).toEqual(['1.27']);
  });
});


it('does not bypass a disabled saved version from an older Region policy', () => {
  const policy = { visible_versions: ['17','21'], allowed_versions:['21'], default_version:'21' };
  expect(resolveCnbPolicyVersion('java', getCnbSelectableVersions(policy), '17', '21', policy)).toEqual('17');
});
