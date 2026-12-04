import {
	beforeAll,
	describe,
	expect,
	test
} from '@jest/globals';

import '../test-artifacts/suppress-render-compat';

import * as utils from './property-path';

describe( 'utils/property-paths module', () => {
	describe( 'arrange(...)', () => {
		describe( 'subset propertyPaths', () => {
			let actual : Array<string>;
			let expected : Array<string>;
			beforeAll(() => {
				expected = [
					'address',
					'matrix.0.1',
					'friends[1]',
					'registered.time',
					'matrix[2][2]',
					'tags[4]',
					'history'
				];
				actual = utils.arrange([
					'address',
					'friends[1].id', // subset
					'registered.time.hours', // subset
					'matrix.0.1',
					'friends[1]',
					'history.places', // subset
					'registered.time',
					'matrix[2][2]',
					'friends[1].name.last', // subset
					'history.places[2].year', // subset
					'tags[4]',
					'history',
					'matrix[2].2',
					'tags.4',
				]);
			});
			test( 'are removed', () => {
				expect( actual ).toEqual( expected );
			} );
			test( 'maintains inclusion order', () => {
				expect( actual ).toStrictEqual( expected );
			} );
		} );
		test( 'removes duplicate propertyPaths', () => {
			const expected = [
				'friends[1]',
				'address',
				'matrix.0.1',
				'history',
				'registered.time',
				'matrix[2][2]',
				'tags[4]'
			];
			const actual = utils.arrange([
				'friends[1]',
				'friends[1]',
				'address',
				'matrix.0.1',
				'history.places[2].year', // subset
				'friends[1]',
				'history',
				'registered.time',
				'address',
				'matrix[2][2]',
				'history',
				'tags[4]'
			]);
			expect( actual ).toEqual( expected );
			expect( actual ).toStrictEqual( expected );
		} );
		describe( 'no duplicates/no subsets found', () => {
			test( 'returns identical propertyPaths list', () => {
				const expected = [
					'address',
					'friends[1]',
					'history',
					'registered.time',
					'tags[4]'
				];
				const actual = utils.arrange( expected );
				expect( actual ).not.toBe( expected );
				expect( actual ).toEqual( expected );
				expect( actual ).toStrictEqual( expected );
			} );
		} );
	} );
	describe( 'ArrayPathResolver class', () => {
		const source = {
			arr: [ 1, 2, 4, 5, 6 ],
			objArr: [
				{ a: 33, arr: [ 33, { z: true } ] },
				{ a: 54, arr: [ 33, { z: true } ] },
				{ a: 7,  arr: [ 33, { z: true } ] }
			],
			b: {
				c: {
					[ -1 ]: { desc: { name: 'Toitytoid', 33: { z: true } } },
					[ 19 ]: { msg: 'Hey 19', arr: [ 33, { z: true }, [ { brand: 'jBoss' }] ] },
					objArr: [
						{ a: 33, arr: [ 33, { z: true } ] },
						{ a: 54, arr: [ 33, { z: true } ] },
						{ a: 7, arr: [ 33, { z: true } ] }
					]
				}
			},
			c: { d: { e: 'test'  } },
			d: true
		}
		const resolver = new utils.ArrayPathResolver( source );
		test( 'base cases containing valid non-negative index keys in path', () => {
			expect( resolver.set([ 'arr', 3 ]).matrix ).toEqual([
				[ 'arr', -2 ],
				[ 'arr', 3 ]
			]);
			expect( resolver.set([ 'b', 'c', 'objArr', 0 ]).matrix ).toEqual([
				[ 'b', 'c', 'objArr', -3 ],
				[ 'b', 'c', 'objArr', 0 ]
			]);
			expect( resolver.set([ 'b', 'c', 'objArr', 2 ]).matrix ).toEqual([
				[ 'b', 'c', 'objArr', -1 ],
				[ 'b', 'c', 'objArr', 2 ]
			]);
			expect( resolver.set([ 'b', 'c', 'objArr', 2, 'a' ]).matrix ).toEqual([
				[ 'b', 'c', 'objArr', -1, 'a' ],
				[ 'b', 'c', 'objArr', 2, 'a' ]
			]);
			expect( resolver.set([ 'b', 'c', 'objArr', 2, 'arr', 1 ]).matrix ).toEqual([
				[ 'b', 'c', 'objArr', -1, 'arr', -1 ],
				[ 'b', 'c', 'objArr', -1, 'arr', 1 ],
				[ 'b', 'c', 'objArr', 2, 'arr', -1 ],
				[ 'b', 'c', 'objArr', 2, 'arr', 1 ]
			]);
			expect( resolver.set( // force a memo node remodeling linked memo node
				[ 'b', 'c', 'objArr', 2, 'a' ],
			).matrix ).toEqual([
				[ 'b', 'c', 'objArr', -1, 'a' ],
				[ 'b', 'c', 'objArr', 2, 'a' ]
			]);
		});
		describe( 'only non-negativ integers referencing a valid array element are processed', () => {
			test( 'negative test', () => {
				expect( resolver.set([ 'b', 'c', 19, 'arr', -1, 0, 'brand' ]).matrix ).toEqual([
					[ 'b', 'c', 19, 'arr', -1, -1, 'brand' ],
					[ 'b', 'c', 19, 'arr', -1, 0, 'brand' ]
				]);
			} );

			test( 'positive test', () => {
				expect( resolver.set([ 'b', 'c', 19, 'arr', 2, 0, 'brand' ]).matrix ).toEqual([
					[ 'b', 'c', 19, 'arr', -1, -1, 'brand' ],
					[ 'b', 'c', 19, 'arr', -1, 0, 'brand' ],
					[ 'b', 'c', 19, 'arr', 2, -1, 'brand' ],
					[ 'b', 'c', 19, 'arr', 2, 0, 'brand' ]
				]);
			} );
		} );
		test( 'throws on non-negative integers referencing out-of-bounds references', () => {
			expect(() => resolver.set([ 'b', 'c', 19, 'arr', 5, 0, 'brand' ]) ).toThrow();
		} );
			
		test( 'returns null for token sets lacking integers', () => {
			expect( resolver.set([ 'c', 'd', 'e' ]).matrix ).toBeNull();
		} );

		test( 'bypasses negative integers as object keys', () => {
			expect( resolver.set([ 'b', 'c', -1 ]).matrix ).toBeNull();
		} );

		test( 'bypasses non-negative integer object keys', () => {
			expect( resolver.set([ 'b', 'c', 19, 'arr', 1, 'z' ]).matrix ).toEqual([
				[ 'b', 'c', 19, 'arr', -2, 'z' ],
				[ 'b', 'c', 19, 'arr', 1, 'z' ]
			]);
		} );

		test( 'returns null where not a single key references an array', () => {
			expect( resolver.set([ 'b', 'c', -1, 'desc', 33, 'is' ]).matrix ).toBeNull();
		} );

		test( 'processes any index referencing valid array anywhere in the source tree including array sources', () => {
			const resolver2 = new utils.ArrayPathResolver([
				'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', [
					's', 't', 'u', 'v', 'w', 'x', 'y', 'z'
				]
			]);
			expect( resolver2.set([ 4 ]).matrix ).toEqual([
				[ -5 ],
				[ 4 ]
			]);
			expect( resolver2.set([ 8, 6 ]).matrix ).toEqual([
				[ -1, -2 ],
				[ -1, 6 ],
				[ 8, -2 ],
				[ 8, 6 ]
			]);
		} );
	} );
} );
