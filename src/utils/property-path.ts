import { type KeyType } from '..';

export interface ArrayInPathInfo {
	indexLocations : Array<number>; // location of index keys within the `pToken` property
	pTokens : Array<KeyType>; // tokenized property path
}

import isInteger from 'lodash.isinteger';

import dotize from '@webkrafters/path-dotize';
import getProperty from '@webkrafters/get-property';

/**
 * Curates the most inclusive propertyPaths from a list of property paths.
 * @example
 * arrange(["a.b.c.d", "a.b", "a.b.z[4].w", "s.t"]) => ["a.b", "s.t"].
 * "a.b" is inclusive of "a.b.c.d": "a.b.c.d" is a subset of "a.b." but not vice versa.
 * "a.b" is inclusive of "a.b.z[4].w": "a.b.z[4].w" is a subset of "a.b." but not vice versa.
 */
export function arrange( propertyPaths : Array<string> ) : Array<string> {
	const { length: total } = propertyPaths;
	if( total <= 16 ) {
		const kept = new ArrangeOrg();
		const arePrefixTokens = createPrefixTokensCheck();
		for( const raw of propertyPaths ) {
			const tokens = dotize( raw ).split( '.' );
			let subsumedByExisting = false;
			const survived = new ArrangeOrg();
			for( let tLen = kept.tokenLists.length, t = 0; t < tLen; t++ ) {
				const existing = kept.tokenLists[ t ];
				// Existing ancestor/equal path already covers incoming path
				if( arePrefixTokens( existing, tokens ) ) {
					subsumedByExisting = true;
					break;
				}
				// Incoming path is an ancestor of an existing path -> drop existing
				!arePrefixTokens( tokens, existing ) &&
				survived.pushTuple( kept.raws[ t ], existing );
			}
			if( subsumedByExisting ) { continue }
			survived.pushTuple( raw, tokens );
			kept.clear();
			for( let rLen = survived.raws.length, r = 0; r < rLen; r++ ) {
				kept.pushTuple( survived.raws[ r ], survived.tokenLists[ r ] );
			}
		}
		return kept.raws;
	}
	const org = new ArrangeOrg( total );
	const sortedIndices : Array<number> = new Array( total );
	for( let i = 0; i < total; i++ ) {
		const raw = propertyPaths[ i ];
		org.setAt( i, raw, dotize( raw ).split( '.' ) );
		sortedIndices[ i ] = i;
	}
	let $ = createKeyNormalize();
	{
		const compareTokens = createPathMatrixComparer( $ );
		// istanbul ignore next
		sortedIndices.sort( ( a, b ) => compareTokens(
			org.tokenLists[ a ] , org.tokenLists[ b ]
		) || a - b );
	}
	const keptIndices: Array<number> = [];
	{
		const arePrefixTokens = createPrefixTokensCheck( $ );
		let currentRoot: Array<KeyType> | null = null;
		for( let i = 0; i < total; i++ ) {
			const idx = sortedIndices[ i ];
			const candTokens = org.tokenLists[ idx ];
			if( currentRoot !== null && arePrefixTokens( currentRoot, candTokens ) ) {
				continue;
			}
			currentRoot = candTokens;
			keptIndices.push( idx );
		}
		$ = null;
	}
	keptIndices.sort( ( a, b ) => a - b );
	const result: Array<string> = new Array( keptIndices.length );
	for( let i = 0; i < keptIndices.length; i++ ) {
		result[ i ] = org.raws[ keptIndices[ i ] ];
	}
	return result;
}

/**
 * calculates rows of index -/+ values mappable unto analyzed property path.
 * use the `set` method to analyze a property path.
 * use the `matrix` property to obtain the array of resulting mapped paths. This property will be null analysis yeilds none.
 */
export class ArrayPathResolver {
	private memo = new ArrayPathMemoNode();
	private source : object;
	private stale = true;
	private suffixTokens = [];
	/** @param source - the entire data object  */
	constructor( source ) { this.source = source }
	get matrix() {
		if( this.stale ) { return null }
		this.rewind();
		let matrix = [[]] as Array<Array<KeyType>>;
		for( let signs = [ 'negative', 'nonNegative' ], { memo } = this; memo !== null; memo = memo.next ) {
			const _matrix = [];
			const { index, next, pTokensSegment } = memo;
			for( const row of matrix ) {
				const prefix = [ ...row, ...pTokensSegment ];
				for( const sign of signs ) {
					const pathTokens = [ ...prefix, index[ sign ] ];
					next === null && pathTokens.push( ...this.suffixTokens );
					_matrix.push( pathTokens );
				}
			}
			matrix = _matrix;
		}
		return matrix;
	}
	/** @param {Array<KeyType>} pathTokens - all array indexes in pathTokens must be non-negative integers */
	set( pathTokens : Array<KeyType> ) : this {
		this.stale = true;
		this.rewind();
		let lastIndexPathTokens = [] as Array<KeyType>;
		const parentTokensSegment = [] as Array<KeyType>;
		for( const index of pathTokens ) {
			if( !isInteger( index ) || ( index as number ) < 0 ) {
				parentTokensSegment.push( index );
				continue;
			}
			const nextIndexParentTokens = [
				...lastIndexPathTokens,
				...parentTokensSegment
			];
			if( !this.memo.matchesPath( parentTokensSegment ) ) {
				const data = getProperty( this.source, nextIndexParentTokens )._value;
				if( !Array.isArray( data ) ) {
					parentTokensSegment.push( index );
					continue;
				}
				this.memo.clear();
				this.memo.pTokensSegment = [ ...parentTokensSegment ];
				this.memo.data = data;
			}
			this.memo.setIndex( index as number );
			this.stale = false;
			lastIndexPathTokens = nextIndexParentTokens;
			lastIndexPathTokens.push( index );
			parentTokensSegment.length = 0;
			if( this.memo.next === null ) {
				this.memo.next = new ArrayPathMemoNode();
				this.memo.next.parent = this.memo;
			}
			this.memo = this.memo.next;
		}
		if( this.stale ) { return this }
		this.memo = this.memo.parent;
		this.memo.next = null;
		this.suffixTokens = pathTokens.slice( lastIndexPathTokens.length );
		return this;
	}
	private rewind() {
		while( this.memo.parent !== null ) {
			this.memo = this.memo.parent
		}
		return this;
	}
}

/** creates a sorting function for list of tokenized paths */
export function createSorter() {
	const compareFn = createPathMatrixComparer();
	return ( propertyPaths : Array<Array<KeyType>> ) => propertyPaths.sort( compareFn );
}

class ArrangeOrg {
	raws : Array<string>;
	tokenLists : Array<Array<KeyType>>;
	constructor( size = 0 ) {
		this.raws = new Array( size );
		this.tokenLists = new Array( size );
	}
	clear() {
		this.raws.length = 0;
		this.tokenLists.length = 0;
	}
	pushTuple( raw : string, tokenizedPath : Array<KeyType> ) {
		this.raws.push( raw );
		this.tokenLists.push( tokenizedPath );
	}
	setAt( index : number, raw : string, tokenizedPath : Array<KeyType> ) {
		this.raws[ index ] = raw;
		this.tokenLists[ index ] = tokenizedPath;
	}
}

class ArrayPathMemoNode {
	data : Array<any>;
	private _currIndex = {} as { negative : number; nonNegative : number; };
	next : ArrayPathMemoNode;
	parent = null as ArrayPathMemoNode;
	/** non-array index path tokens continuation from the parent's segment to this index value */
	pTokensSegment : Array<KeyType>;
	clear() {
		this._currIndex.negative = null;
		this._currIndex.nonNegative = null;
		this.data = null;
		this.next = null;
		this.pTokensSegment = [];
	}
	matchesPath( pTokensSegment : Array<KeyType> ) {
		const pTokens = this.pTokensSegment;
		if( !pTokens || pTokens.length !== pTokensSegment.length ) { return false }
		for( let t = 0; t < pTokens.length; t++ ) {
			if( pTokensSegment[ t ] !== pTokens[ t ] ) {
				return false;
			}
		}
		return true;
	}
	get index() { return this._currIndex }
	setIndex( nonNegativeIndex : KeyType )
	setIndex( nonNegativeIndex : number )
	setIndex( nonNegativeIndex : any ) {
		if( this._currIndex.nonNegative === nonNegativeIndex ) { return }
		if( nonNegativeIndex >= this.data.length ) {
			throw new Error( 'Referenced property path token must be a valid non-negative integer occurring within its property length.' );
		}
		this._currIndex.negative = nonNegativeIndex - this.data.length;
		this._currIndex.nonNegative = nonNegativeIndex;
		this.next = null;
	}
}

function createPrefixTokensCheck( $ = createKeyNormalize() ) {
	return (
		{ length: pLen, ...prefix } : Array<KeyType>,
		target: Array<KeyType>
	) => {
		if( pLen > target.length ) { return false }
		for( let p = 0; p < pLen; p++ ) {
			if( $( prefix[ p ] ) !== $( target[ p ] ) ) {
				return false;
			}
		}
		return true;
	}
}

function createPathMatrixComparer( $ = createKeyNormalize() ) {
	return (
		{ length: aLen, ...a }: Array<KeyType>,
		{ length: bLen, ...b }: Array<KeyType>
	) => {
		let len = aLen;
		let szComp = 1 as -1|0|1;
		if( aLen === bLen ) { szComp = 0 }
		else if( aLen < bLen ) {
			len = bLen;
			szComp = 1;
		}
		for( let i = 0; i < len; i++ ) {
			const aToken = $( a[ i ] );
			const bToken = $( b[ i ] );
			if( aToken < bToken ) { return -1 }
			if( aToken > bToken ) { return 1 }
		}
		return szComp;
	};
}

function createKeyNormalize() {
	const strDict = {};
	return v => {
		if( !( v in strDict ) ) {
			if( v === null || typeof v === 'undefined' ) { return v }
			strDict[ v ] = Number.isInteger( v ) ? v : v.toString();
		}
		return strDict[ v ];
	}
};

