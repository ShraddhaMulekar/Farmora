module.exports = {
  preset: '@react-native/jest-preset',
  // React Navigation and react-native-screens ship modern ES module syntax
  // (import/export) instead of pre-compiled CommonJS. Jest ignores
  // node_modules by default, so without this override it can't parse those
  // packages and every test fails with "Unexpected token 'export'". This
  // whitelists just the packages that need it, instead of transforming all
  // of node_modules (which would make tests much slower).
  transformIgnorePatterns: [
    'node_modules/(?!(@react-native|react-native|@react-navigation)/)',
  ],
};
