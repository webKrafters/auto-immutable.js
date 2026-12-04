import type {
    Changes,
    Listener,
    UpdatePayload,
    UpdatePayloadArray,
	UpdatePayloadArrayCore,
	UpdatePayloadArrayCoreCloneable,
	UpdatePayloadCore,
	UpdatePayloadCoreCloneable,
    Value
} from '.';

import clonedeep from '@webkrafters/clone-total';

import { makeReadonly } from './utils';

import setValue from './set';

import { Immutable } from './main';

import AccessorCache from './model/accessor-cache';

export const deps = { noop: () => {}, setValue };

export interface Source<T extends Value> {
    key: Immutable<T>,
    map: WeakMap<Immutable<T>, AccessorCache<T>>
}

export class Connection<T extends Value> {

    private _endSourceWatch : () => void;
    private _id : string;
    private _source : Source<T>;

    constructor( id : string, source: Source<T> ){
        this._id = id;
        this._source = source;
        this._endSourceWatch = this._source.key.onClose(
            () => this.disconnect()
        );
    }

    get disconnected() {
        if( !this._source ) { return true }
        if( this.cache instanceof AccessorCache ) { return false }
        // addresses eventual gc collection of source immutable when not
        // properly disposed. (i.e. w/o calling Immutable.close(...) prior)
        // istanbul ignore next
        this._source = undefined;
        // istanbul ignore next
        return true;
    }
    
    get instanceId() { return this._id }

    @invoke
    disconnect() {
        this.cache.unlinkClient( this._id );
        this._endSourceWatch();
        this._endSourceWatch = undefined;
        this._source = undefined;
    }

    /** @param - defaults to the `GLOBAL_SELECTOR` via the `accessorCache.get` method */
    @invoke
    get( ...propertyPaths : Array<string> ) {
        return this.cache.get( this._id, ...propertyPaths );
    }
  
    set( changes : UpdatePayload<T>, onComplete? : Listener ) : void;
	set( changes : UpdatePayloadArray<T>, onComplete? : Listener ) : void;
	set( changes : UpdatePayloadArrayCore<T>, onComplete? : Listener ) : void;
	set( changes : UpdatePayloadArrayCoreCloneable<T>, onComplete? : Listener ) : void;
	set( changes : UpdatePayloadCore<T>, onComplete? : Listener ) : void;
	set( changes : UpdatePayloadCoreCloneable<T>, onComplete? : Listener ) : void;
	set( changes : Changes<T>, onComplete? : Listener ) : void;
    @invoke
    set( changes : any, onComplete: Listener = deps.noop ) : void {
        deps.setValue(
            this.cache.origin,
            changes,
            ( changes, paths, rawPaths ) => {
                let sharedChanges = clonedeep( changes );
                this.cache.atomize( changes, rawPaths );
                sharedChanges = makeReadonly( sharedChanges );
                const rPaths = makeReadonly( paths );
                onComplete( sharedChanges, rPaths, this._id );
                setTimeout(() => this.cache.broadcastBy(
                    this._id, sharedChanges, rPaths
                ), 0 );
            }
        );
    }

    /** allows direct subscription to cache updates */
    @invoke
    watch( listener : Listener ) {
        this.cache.listen( this._id, listener );
    }

    /** allows direct subscription to cache updates */
    @invoke
    unwatch( listener : Listener ) {
        this.cache.unlisten( this._id, listener );
    }

    private get cache () {
        return this._source?.map?.get?.( this._source.key );
    }
    
}

function invoke<C>( method: Function, context: C ) {
    return function (
        this: Connection<Value>,
        ...args: Array<any>
    ) {
        if( this.disconnected ) { return }
        return method.apply( this, args ) };
}
