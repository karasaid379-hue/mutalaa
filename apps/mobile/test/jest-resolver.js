// The React Native preset resolver, with the Reanimated resolver around it (which includes the Worklets one):
// neither library has its native part under Jest, so their resolvers skip the `.native` files that need it.
const reactNativeResolver = require('@react-native/jest-preset/jest/resolver');
const reanimatedResolver = require('react-native-reanimated/jest/resolver');

module.exports = (request, options) =>
  reanimatedResolver(request, {
    ...options,
    defaultResolver: (path, inner) =>
      reactNativeResolver(path, { ...inner, defaultResolver: options.defaultResolver }),
  });
