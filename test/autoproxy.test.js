'use strict';

const assert = require('node:assert/strict');
const { describe, it } = require('node:test');

const autoproxy = require('../autoproxy');

function wrapWithClass(Wrapper) {
  return autoproxy(function() {
    return Wrapper;
  });
}

describe('autoproxy', () => {
  it('proxies static data properties with live bidirectional sync', () => {
    class Original {
      static count = 4;
      static initialUndefined = undefined;
    }
    class Wrapper {}

    const Decorated = wrapWithClass(Wrapper)(Original);
    assert.equal(Decorated, Wrapper);
    assert.equal(Decorated.count, 4);
    assert.equal(Decorated.initialUndefined, undefined);
    assert.equal('initialUndefined' in Decorated, true);

    Original.count = 6;
    assert.equal(Decorated.count, 6);

    Decorated.count = 8;
    assert.equal(Original.count, 8);

    Decorated.initialUndefined = 'set';
    assert.equal(Original.initialUndefined, 'set');
  });

  it('preserves read/write descriptor semantics and flags on static properties', () => {
    let getterBacked = 10;
    let readWriteBacked = 'initial';
    const writtenValues = [];

    class Original {}
    Object.defineProperties(Original, {
      readOnlyData: {
        value: 'fixed',
        writable: false,
        enumerable: true,
        configurable: true,
      },
      nonConfigurableData: {
        value: 'sealed',
        writable: false,
        enumerable: false,
        configurable: false,
      },
      getterOnly: {
        get() {
          return getterBacked;
        },
        enumerable: true,
        configurable: true,
      },
      readWriteAccessor: {
        get() {
          return readWriteBacked;
        },
        set(value) {
          readWriteBacked = value;
        },
        enumerable: false,
        configurable: true,
      },
      writeOnly: {
        set(value) {
          writtenValues.push(value);
        },
        enumerable: true,
        configurable: true,
      },
      emptyAccessor: {
        get: undefined,
        set: undefined,
        enumerable: true,
        configurable: true,
      },
    });

    class Wrapper {}
    const Decorated = wrapWithClass(Wrapper)(Original);

    const readOnlyDescriptor = Object.getOwnPropertyDescriptor(Decorated, 'readOnlyData');
    assert.equal(typeof readOnlyDescriptor.get, 'function');
    assert.equal(readOnlyDescriptor.set, undefined);
    assert.equal(readOnlyDescriptor.enumerable, true);
    assert.equal(readOnlyDescriptor.configurable, true);
    assert.equal(Decorated.readOnlyData, 'fixed');
    assert.throws(() => {
      Decorated.readOnlyData = 'mutated';
    }, TypeError);
    Object.defineProperty(Original, 'readOnlyData', { value: 'redefined' });
    assert.equal(Decorated.readOnlyData, 'redefined');

    const nonConfigurableDescriptor = Object.getOwnPropertyDescriptor(Decorated, 'nonConfigurableData');
    assert.equal(nonConfigurableDescriptor.enumerable, false);
    assert.equal(nonConfigurableDescriptor.configurable, false);
    assert.equal(nonConfigurableDescriptor.set, undefined);
    assert.equal(Decorated.nonConfigurableData, 'sealed');

    const getterOnlyDescriptor = Object.getOwnPropertyDescriptor(Decorated, 'getterOnly');
    assert.equal(typeof getterOnlyDescriptor.get, 'function');
    assert.equal(getterOnlyDescriptor.set, undefined);
    assert.equal(Decorated.getterOnly, 10);
    getterBacked = 20;
    assert.equal(Decorated.getterOnly, 20);
    assert.throws(() => {
      Decorated.getterOnly = 30;
    }, TypeError);

    const readWriteDescriptor = Object.getOwnPropertyDescriptor(Decorated, 'readWriteAccessor');
    assert.equal(typeof readWriteDescriptor.get, 'function');
    assert.equal(typeof readWriteDescriptor.set, 'function');
    assert.equal(readWriteDescriptor.enumerable, false);
    assert.equal(Decorated.readWriteAccessor, 'initial');
    Decorated.readWriteAccessor = 'updated';
    assert.equal(Original.readWriteAccessor, 'updated');
    assert.equal(Decorated.readWriteAccessor, 'updated');

    const writeOnlyDescriptor = Object.getOwnPropertyDescriptor(Decorated, 'writeOnly');
    assert.equal(writeOnlyDescriptor.get, undefined);
    assert.equal(typeof writeOnlyDescriptor.set, 'function');
    assert.equal(Decorated.writeOnly, undefined);
    Decorated.writeOnly = 'hello';
    assert.deepEqual(writtenValues, ['hello']);

    const emptyDescriptor = Object.getOwnPropertyDescriptor(Decorated, 'emptyAccessor');
    assert.equal('value' in emptyDescriptor, false);
    assert.equal(emptyDescriptor.get, undefined);
    assert.equal(emptyDescriptor.set, undefined);
    assert.equal(Decorated.emptyAccessor, undefined);
    assert.throws(() => {
      Decorated.emptyAccessor = 'nope';
    }, TypeError);
  });

  it('proxies own static and prototype Symbol properties with live sync', () => {
    const staticSymbol = Symbol('static');
    const readOnlySymbol = Symbol('readOnly');
    const prototypeSymbol = Symbol('prototype');

    class Original {}
    Original[staticSymbol] = 'alpha';
    Object.defineProperty(Original, readOnlySymbol, {
      value: 'const',
      writable: false,
      enumerable: false,
      configurable: true,
    });
    Original.prototype[prototypeSymbol] = function() {
      return 'prototype-result';
    };

    class Wrapper {}
    const Decorated = wrapWithClass(Wrapper)(Original);

    assert.equal(Decorated[staticSymbol], 'alpha');
    Decorated[staticSymbol] = 'beta';
    assert.equal(Original[staticSymbol], 'beta');

    assert.equal(Decorated[readOnlySymbol], 'const');
    assert.equal(Object.getOwnPropertyDescriptor(Decorated, readOnlySymbol).set, undefined);
    assert.throws(() => {
      Decorated[readOnlySymbol] = 'fail';
    }, TypeError);

    assert.equal(new Decorated()[prototypeSymbol](), 'prototype-result');
  });

  it('proxies prototype methods and accessors and runs methods with wrapper this', () => {
    let prototypeValue = 'start';
    const prototypeWrites = [];

    class Original {
      identify() {
        return this.tag;
      }
      get value() {
        return prototypeValue;
      }
      set value(next) {
        prototypeValue = next;
      }
      get readOnly() {
        return prototypeValue.toUpperCase();
      }
      set sink(item) {
        prototypeWrites.push(item);
      }
    }

    class Wrapper {
      constructor(tag) {
        this.tag = tag;
      }
    }

    const Decorated = wrapWithClass(Wrapper)(Original);
    const instance = new Decorated('wrapper-instance');

    assert.equal(instance.identify(), 'wrapper-instance');
    assert.equal(Object.getOwnPropertyDescriptor(Decorated.prototype, 'identify').enumerable, false);

    assert.equal(instance.value, 'start');
    instance.value = 'next';
    assert.equal(Original.prototype.value, 'next');
    assert.equal(instance.readOnly, 'NEXT');
    assert.throws(() => {
      instance.readOnly = 'fail';
    }, TypeError);

    assert.equal(Object.getOwnPropertyDescriptor(Decorated.prototype, 'sink').get, undefined);
    instance.sink = 42;
    assert.deepEqual(prototypeWrites, [42]);

    // Verify live sync when replacing the original prototype method after decoration
    Original.prototype.identify = function() {
      return `updated:${this.tag}`;
    };
    assert.equal(instance.identify(), 'updated:wrapper-instance');
  });

  it('does not overwrite own or inherited properties on decorated target or its prototype', () => {
    const sharedSymbol = Symbol('shared');

    class Base {
      static inheritedStatic = 'base-static';
      inheritedMethod() {
        return 'base-method';
      }
    }
    Base[sharedSymbol] = 'base-symbol';

    class Wrapper extends Base {
      static ownStatic = 'wrapper-static';
      ownMethod() {
        return 'wrapper-method';
      }
    }

    class Original {
      static ownStatic = 'original-static';
      static inheritedStatic = 'original-inherited';
      static uniqueStatic = 'original-unique';
      ownMethod() {
        return 'original-method';
      }
      inheritedMethod() {
        return 'original-inherited-method';
      }
      uniqueMethod() {
        return 'original-unique-method';
      }
    }
    Original[sharedSymbol] = 'original-symbol';

    const Decorated = wrapWithClass(Wrapper)(Original);
    const instance = new Decorated();

    assert.equal(Decorated.name, 'Wrapper');
    assert.equal(Decorated.ownStatic, 'wrapper-static');
    assert.equal(Decorated.inheritedStatic, 'base-static');
    assert.equal(Decorated[sharedSymbol], 'base-symbol');
    assert.equal(Decorated.uniqueStatic, 'original-unique');

    assert.equal(Decorated.prototype.constructor, Wrapper);
    assert.equal(instance.ownMethod(), 'wrapper-method');
    assert.equal(instance.inheritedMethod(), 'base-method');
    assert.equal(instance.uniqueMethod(), 'original-unique-method');
  });

  it('handles targets and wrappers without prototype properties', () => {
    const tagSymbol = Symbol('tag');

    const originalArrow = () => 'original';
    originalArrow.label = 'arrow';
    originalArrow[tagSymbol] = 1;
    const wrappedArrow = () => 'wrapped';
    const decoratedArrow = autoproxy(() => wrappedArrow)(originalArrow);
    assert.equal(decoratedArrow, wrappedArrow);
    assert.equal(decoratedArrow.label, 'arrow');
    assert.equal(decoratedArrow[tagSymbol], 1);

    const originalBound = function() {}.bind(null);
    originalBound.fromBound = true;
    const wrappedBound = function() {}.bind(null);
    const decoratedBound = autoproxy(() => wrappedBound)(originalBound);
    assert.equal(decoratedBound.fromBound, true);

    const originalMethod = { method() {} }.method;
    originalMethod.fromShorthand = 'yes';
    const wrappedMethod = { wrap() {} }.wrap;
    const decoratedMethod = autoproxy(() => wrappedMethod)(originalMethod);
    assert.equal(decoratedMethod.fromShorthand, 'yes');

    const plainSource = Object.assign(Object.create(null), { key: 'value', [tagSymbol]: 2 });
    const plainTarget = Object.create(null);
    const decoratedPlain = autoproxy(() => plainTarget)(plainSource);
    assert.equal(decoratedPlain.key, 'value');
    assert.equal(decoratedPlain[tagSymbol], 2);

    function functionWithNullPrototype() {}
    functionWithNullPrototype.prototype = null;
    functionWithNullPrototype.meta = 'ok';
    function wrapperWithPrimitivePrototype() {}
    wrapperWithPrimitivePrototype.prototype = 123;
    const decoratedWithPrimitivePrototype = autoproxy(() => wrapperWithPrimitivePrototype)(
      functionWithNullPrototype,
    );
    assert.equal(decoratedWithPrimitivePrototype.meta, 'ok');

    // Proxy a class onto a plain object so .prototype becomes shared and skipped on the prototype pass
    class SourceClass {
      static flag = true;
      ping() {
        return 'pong';
      }
    }
    const plainWrapper = {};
    const decoratedObject = autoproxy(() => plainWrapper)(SourceClass);
    assert.equal(decoratedObject.flag, true);
    assert.equal(decoratedObject.prototype, SourceClass.prototype);

    // Skip prototype proxying when the wrapper already shares the source prototype reference
    function SharedSource() {}
    SharedSource.staticProperty = 'shared';
    SharedSource.prototype.method = () => 'ok';
    function SharedWrapper() {}
    SharedWrapper.prototype = SharedSource.prototype;
    const decoratedShared = autoproxy(() => SharedWrapper)(SharedSource);
    assert.equal(decoratedShared.staticProperty, 'shared');
    assert.equal(decoratedShared.prototype, SharedSource.prototype);

    // Skip phantom keys returned by a Proxy ownKeys trap without a descriptor
    const proxySource = new Proxy({ present: 7 }, {
      ownKeys() {
        return ['phantom', 'present'];
      },
      getOwnPropertyDescriptor(target, key) {
        if (key === 'phantom') {
          return undefined;
        }
        return Object.getOwnPropertyDescriptor(target, key);
      },
    });
    const proxyTarget = {};
    autoproxy(() => proxyTarget)(proxySource);
    assert.equal('phantom' in proxyTarget, false);
    assert.equal(proxyTarget.present, 7);
  });

  it('returns nullish, primitive, or identical decorator results without throwing', () => {
    class Original {
      static value = 1;
    }

    for (const nonObject of [undefined, null, 0, 'text', false, Symbol('s')]) {
      assert.equal(autoproxy(() => nonObject)(Original), nonObject);
    }

    const wrapper = {};
    for (const nonObjectTarget of [undefined, null, 42, 'str']) {
      assert.equal(autoproxy(() => wrapper)(nonObjectTarget), wrapper);
    }

    const originalDescriptor = Object.getOwnPropertyDescriptor(Original, 'value');
    const same = autoproxy((target) => target)(Original);
    assert.equal(same, Original);
    assert.deepEqual(Object.getOwnPropertyDescriptor(Original, 'value'), originalDescriptor);
  });

  it('forwards this binding and all extra arguments to the decorator', () => {
    const calls = [];
    const context = { name: 'owner' };

    const wrapped = autoproxy(function(target, ...rest) {
      calls.push({ receiver: this, argumentCount: arguments.length, target, rest });
      return class Wrapper {};
    });

    class Original {
      static tag = 'original';
    }

    const Decorated = wrapped.call(context, Original, { kind: 'class' }, 'extra');
    assert.equal(Decorated.tag, 'original');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].receiver, context);
    assert.equal(calls[0].argumentCount, 3);
    assert.equal(calls[0].target, Original);
    assert.deepEqual(calls[0].rest, [{ kind: 'class' }, 'extra']);

    // Verify zero-argument invocation forwards arguments.length === 0
    wrapped.call(context);
    assert.equal(calls[1].argumentCount, 0);
  });

  it('composes across stacked autoproxy decorators', () => {
    const deepSymbol = Symbol('deep');
    const writes = [];

    class Original {
      static count = 1;
      greet() {
        return 'hi';
      }
    }
    Original[deepSymbol] = 'secret';
    Object.defineProperties(Original, {
      constant: { value: 'immutable', writable: false, enumerable: true, configurable: true },
      sink: {
        set(value) {
          writes.push(value);
        },
        enumerable: true,
        configurable: true,
      },
    });

    class Middle {
      static middleOnly = 'middle';
    }
    class Outer {
      static outerOnly = 'outer';
    }

    const middleDecorator = wrapWithClass(Middle);
    const outerDecorator = wrapWithClass(Outer);
    const Decorated = outerDecorator(middleDecorator(Original));

    assert.equal(Decorated, Outer);
    assert.equal(Decorated.outerOnly, 'outer');
    assert.equal(Decorated.middleOnly, 'middle');
    assert.equal(Decorated.count, 1);
    assert.equal(Decorated[deepSymbol], 'secret');
    assert.equal(Decorated.constant, 'immutable');
    assert.equal(new Decorated().greet(), 'hi');

    Decorated.count = 99;
    assert.equal(Original.count, 99);
    assert.equal(Middle.count, 99);

    Decorated.sink = 'logged';
    assert.deepEqual(writes, ['logged']);
    assert.equal(Object.getOwnPropertyDescriptor(Decorated, 'sink').get, undefined);

    assert.throws(() => {
      Decorated.constant = 'override';
    }, TypeError);
  });

  it('skips non-extensible targets and prototypes safely without blocking extensible counterparts', () => {
    class Original {
      static value = 123;
      action() {
        return 'acted';
      }
    }

    // Skip non-extensible wrapper constructors while still proxying their extensible prototypes
    for (const lockObject of [Object.freeze, Object.seal, Object.preventExtensions]) {
      class LockedWrapper {}
      lockObject(LockedWrapper);
      const Decorated = wrapWithClass(LockedWrapper)(Original);
      assert.equal(Decorated, LockedWrapper);
      assert.equal(Decorated.value, undefined);
      assert.equal(new Decorated().action(), 'acted');
    }

    // Skip non-extensible wrapper prototypes while still proxying extensible constructors
    class FrozenPrototypeWrapper {}
    Object.freeze(FrozenPrototypeWrapper.prototype);
    const DecoratedFrozenPrototype = wrapWithClass(FrozenPrototypeWrapper)(Original);
    assert.equal(DecoratedFrozenPrototype.value, 123);
    assert.equal(new DecoratedFrozenPrototype().action, undefined);
  });
});
