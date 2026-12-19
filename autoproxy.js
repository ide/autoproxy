'use strict';

function autoproxy(decorator) {
  return function(target) {
    const decoratedTarget = decorator.apply(this, arguments);
    if (decoratedTarget !== target && isObject(decoratedTarget) && isObject(target)) {
      proxyProperties(decoratedTarget, target);
      proxyProperties(decoratedTarget.prototype, target.prototype);
    }
    return decoratedTarget;
  };
}

function proxyProperties(target, source) {
  if (!isObject(target) || !isObject(source) || target === source || !Object.isExtensible(target)) {
    return;
  }

  for (const key of Reflect.ownKeys(source)) {
    if (key in target) {
      continue;
    }

    const descriptor = Object.getOwnPropertyDescriptor(source, key);
    if (!descriptor) {
      continue;
    }

    const proxyDescriptor = {
      configurable: descriptor.configurable,
      enumerable: descriptor.enumerable,
      get: undefined,
      set: undefined,
    };

    if ('value' in descriptor || descriptor.get !== undefined) {
      proxyDescriptor.get = function() {
        return source[key];
      };
    }

    if (descriptor.writable || descriptor.set !== undefined) {
      proxyDescriptor.set = function(value) {
        source[key] = value;
      };
    }

    Object.defineProperty(target, key, proxyDescriptor);
  }
}

function isObject(value) {
  return (typeof value === 'object' && value !== null) || typeof value === 'function';
}

module.exports = autoproxy;
