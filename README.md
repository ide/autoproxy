# autoproxy

A higher-order decorator to automatically proxy properties from the original function to the decorated one so that higher-order components don't get in the way.

## How does autoproxy help?

Autoproxy exposes a class's static and prototype properties through a wrapper class.

For example, a React component with Redux looks like this:

```js
@connect(data => ({ size: data.layout.size }))
class Box extends React.Component {
  static NUMBER_OF_SIDES = 4;
  bounce() {
    ...
  }
  render() {
    ...
  }
}
```

This component defines a static property called `NUMBER_OF_SIDES` and a method called `bounce`.

### Without autoproxy

Without autoproxy, accessing these properties requires reaching through the wrapper:

```js
class Root extends React.Component {
  render() {
    return <Box ref={component => { this._box = component; }} />;
  }
  componentDidMount() {
    console.log('There are %d sides', Box.WrappedComponent.NUMBER_OF_SIDES);
    this._box.getWrappedInstance().bounce();
  }
}
```

We need `WrappedComponent` and `getWrappedInstance()` because the `connect` decorator wraps the underlying class and `Box` refers to the wrapper class. As a result, `Box.NUMBER_OF_SIDES` and `this._box.bounce` are both `undefined`.

### With autoproxy

With `autoproxy`, the wrapper class automatically proxies the underlying class's properties. Wrap a decorator with `autoproxy`:

```js
@autoproxy(connect(data => ({ size: data.layout.size })))
class Box extends React.Component {
  ...
}
```

Then you can write `Box.NUMBER_OF_SIDES` and `this._box.bounce`.

### Caveat: prototype method `this` binding

Proxied prototype methods run with the wrapper instance as `this`, not a hidden wrapped instance. In the example above, `this._box.bounce()` calls `Box.prototype.bounce` with `this` bound to the `connect` wrapper rather than the inner `Box` instance, so any method that reads inner instance state, props, or refs must be called on the wrapped instance directly.
