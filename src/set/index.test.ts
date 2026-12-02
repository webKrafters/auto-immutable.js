import {
	afterAll,
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	jest,
	test
} from '@jest/globals';

import type { Changes, Listener } from '..';

import type { SourceData } from '../test-artifacts/data/create-data-obj';

import {
	CLEAR_TAG,
	DELETE_TAG,
	MOVE_TAG,
	PUSH_TAG,
	REPLACE_TAG,
	SET_TAG,
	SPLICE_TAG
} from '../constants';

import clonedeep from '@webkrafters/clone-total';

import setValue from '.';

import createSourceData from '../test-artifacts/data/create-data-obj';

type Value = Partial<SourceData>

type WithMatrix = ReturnType<typeof withMatrix>;

const withMatrix = (() => {
	const matrix = [
		[ 1, 2, 3, 4, 5, 6, 7 ],
		[ 1, 2, 3, 4, 5, 6, 7 ],
		[ 1, 2, 3, 4, 5, 6, 7 ]
	];
	return () => {
		const data = createSourceData() as SourceData & {matrix: typeof matrix};
		data.matrix = matrix;
		return clonedeep( data );
	};
})();	

describe( 'setValue(...)', () => {
	const value = withMatrix() as Value;
	describe( 'basics', () => {
		let newAge : number;
		let changes : Changes<Value>;
		let onChangeMock : jest.Mock;
		let prevAge : number;
		beforeAll(() => {
			newAge = 56;
			changes = { age: newAge };
			onChangeMock = jest.fn();
			prevAge = value.age as number;
			setValue( value, changes, onChangeMock );
		});
		afterAll(() => { value.age = prevAge })
		test( 'updates value with new changes', () => expect( value.age ).toBe( newAge ) );
		test( 'notifies listeners of the final resulting changes and affected paths', () => {
			expect( onChangeMock ).toHaveBeenCalledTimes( 1 );
			expect( onChangeMock ).toHaveBeenCalledWith( changes, [[ 'age' ]], [[ 'age' ]] );
		} );
	} );
	describe( 'attempt resulting in value change', () => {
		let onChangeMock : jest.Mock;
		let registered : Value["registered"];
		let changes : Changes<Value>;
		beforeAll(() => {
			onChangeMock = jest.fn();
			registered = clonedeep( value.registered );
			changes = {
				history: {
					places: {
						[ -3 ]: { city: 'Wichita' }, // new value
						2: { city: 'Jacksonville' } // new value
					}
				} as unknown as SourceData["history"],
				registered: {
					day: 30, // new value
					month: 2,
					time: {
						hours: 9,
						seconds: 46
					},
					year: 2020 // new value
				}
			};
			setValue( value, changes, onChangeMock );
		});
		afterAll(() => { value.registered = registered });
		test( 'updates only new incoming changes', () => {
			// @ts-ignore
			expect( value.registered?.time ).toStrictEqual( registered.time );
			[ 'day', 'year' ].forEach( k => {
				// @ts-ignore
				expect( value.registered[ k ] ).not.toEqual( registered[ k ] );
				// @ts-ignore
				expect( value.registered?.[ k ] ).toBe( changes.registered[ k ] );
			} );
			const value2 = createSourceData();
			const registered2 = clonedeep( value2.registered );
			const changes2 = clonedeep( changes );
			// @ts-ignore
			changes2.registered.time.hours = 17; // also add new `hours` value update to `time` object
			setValue( value2, changes2 );
			expect( value2.registered.time ).not.toEqual( registered2.time );
			expect( value2.registered.time.hours ).not.toBe( registered2.time.hours );
			expect( value2.registered.time.minutes ).toBe( registered2.time.minutes );
			expect( value2.registered.time.seconds ).toBe( registered2.time.seconds );
		} )
		test( 'sends value change notifications', () => {
			expect( onChangeMock ).toHaveBeenCalledTimes( 1 );
		} );
		test( 'communicates the final resulting changes with affected paths asc. order as part of value change notification', () => {
			expect( onChangeMock ).toHaveBeenCalledWith({
				history: {
					places: [
						{ city: 'Wichita' }, // new value
						undefined,
						{ city: 'Jacksonville' } // new value
					]
				},
				registered: {
					day: 30,
					year: 2020
				}
			}, [
				[ 'history', 'places', -3, 'city' ],
				[ 'history', 'places', -1, 'city' ],
				[ 'history', 'places', 0, 'city' ],
				[ 'history', 'places', 2, 'city' ],
				[ 'registered', 'day' ],
				[ 'registered', 'year' ]
			], [
				[ 'history', 'places', 2, 'city' ],
				[ 'history', 'places', 0, 'city' ],
				[ 'registered', 'day' ],
				[ 'registered', 'year' ]
			]);
		} );
		test( 'communicates both negative and postive indexes for indexed writes', () => {
			expect( onChangeMock.mock.calls[ 0 ][ 1 ] ).toEqual( expect.arrayContaining([
				[ 'history', 'places', 2, 'city' ],  // neeg. counterpart for the [2] indexed write
				[ 'history', 'places', 0, 'city' ] // pos. counterpart for the [-3] indexed write
			]) )
		} );
	} );
	describe( 'attempt resulting in no value change', () => {
		let onChangeMock : jest.Mock;
		let registered : Value["registered"];
		beforeAll(() => {
			onChangeMock = jest.fn();
			registered = clonedeep( value.registered );
			setValue( value, {
				registered: {
					day: 18,
					month: 2,
					time: {
						hours: 9,
						seconds: 46
					},
					year: 2016
				}
			}, onChangeMock );
		});
		test( 'performs no updates', () => {
			expect( value.registered ).toStrictEqual( registered );
		} );
		test( 'sends no value change notifications', () => {
			expect( onChangeMock ).not.toHaveBeenCalled();
		} );
	} );
	describe( 'sequentially processes array of update payloads', () => {
		test( 'for one-dim array', () => {
			const value = createSourceData();
			setValue( value, [
				{ tags: { [ PUSH_TAG ]: [ '_88_' ] } },
				{ tags: { [ MOVE_TAG ]: [ 0, 2 ] } },
				{ tags: { [ DELETE_TAG ]: [ 2 ] } },
				{ tags: { [ SPLICE_TAG ]: [ 4, 1, '_90_' ] } },
				{ tags: { 2: 'jiveTest' } }
			] as unknown as Changes<Value> );
			expect( value.tags ).toStrictEqual([
				'nisi',
				'dolor',
				'jiveTest',
				'ullamco',
				'_90_',
				'proident',
				'_88_'
			]);
		} );
		test( 'for multi-dim array', () => {
			const value = withMatrix();
			setValue( value, [
				{ matrix: { [ 2 ]: { [ PUSH_TAG ]: [ 1024 ] } } },
				{ matrix: { [ 2 ]: { [ MOVE_TAG ]: [ 0, 2 ] } } },
				{ matrix: { [ 2 ]: { [ DELETE_TAG ]: [ 2 ] } } },
				{ matrix: { [ 2 ]: { [ SPLICE_TAG ]: [ 4, 1, 4096 ] } } },
				{ matrix: { [ 2 ]: { 2: 512 } } }
			] as unknown as Changes<Value>[] );
			expect( value.matrix ).toEqual([
				[ 1, 2, 3, 4, 5, 6, 7 ],
				[ 1, 2, 3, 4, 5, 6, 7 ],
				[ 2, 3, 512, 5, 4096, 7, 1024 ], // <----
			]);
		} );
		test( 'for multi-dim array using negative indexing', () => {
			const value = withMatrix();
			setValue( value, [
				{ matrix: { [ -2 ]: { [ PUSH_TAG ]: [ 1024 ] } } },
				{ matrix: { [ -2 ]: { [ MOVE_TAG ]: [ 0, 2 ] } } },
				{ matrix: { [ -2 ]: { [ DELETE_TAG ]: [ 2 ] } } },
				{ matrix: { [ -2 ]: { [ SPLICE_TAG ]: [ 4, 1, 4096 ] } } },
				{ matrix: { [ -2 ]: { 2: 512 } } }
			] as unknown as Changes<Value>[] );
			expect( value.matrix ).toEqual([
				[ 1, 2, 3, 4, 5, 6, 7 ],
				[ 2, 3, 512, 5, 4096, 7, 1024 ], // <----
				[ 1, 2, 3, 4, 5, 6, 7 ]
			]);
		} );
	} );
	describe( 'array value subtree', () => {
		describe( 'is wholly replaced if new value is neither an array nor an indexed object', () => {
			test( 'for one-dim array', () => {
				const value = createSourceData();
				const friends = 'TEST FRIEND STUB' as unknown as Value["friends"];
				setValue( value, { friends } as Changes<Value> );
				expect( value.friends ).toBe( friends );
			} );
			test( 'for multi-dim array', () => {
				const value = withMatrix();
				const entry = 'TEST ENTRY STUB'; // as unknown as WithMatrix["friends"];
				setValue( value, { matrix: { 1: entry } } as Changes<Value> );
				expect( value.matrix ).toEqual([
					[ 1, 2, 3, 4, 5, 6, 7 ],
					entry, // <----
					[ 1, 2, 3, 4, 5, 6, 7 ]
				]);
			} );
			test( 'for multi-dim array using negative indexing', () => {
				const value = withMatrix();
				const entry = 'TEST ENTRY STUB'; // as unknown as WithMatrix["friends"];
				setValue( value, { matrix: { [ -3 ]: entry } } as Changes<Value> );
				expect( value.matrix ).toEqual([
					entry, // <----
					[ 1, 2, 3, 4, 5, 6, 7 ],
					[ 1, 2, 3, 4, 5, 6, 7 ]
				]);
			} );
		} );
		describe( 'using indexed object to update array at specific indexes', () => {
			const _value = value as WithMatrix;
			let changes : Changes<WithMatrix>;
			let onChangeMock : jest.Mock;
			let origFriendsSlice : WithMatrix["friends"];
			let origMatrixSlice : WithMatrix["matrix"];
			beforeAll(() => {
				origFriendsSlice = clonedeep( _value.friends );
				origMatrixSlice = clonedeep( _value.matrix );
				changes = {
					friends: {
						[ 1 ]: { name: { first: 'Virginia' } },
						[ -1 ]: {
							id: 5,
							name: { first: 'Kathy', last: 'Smith' }
						}
					},
					matrix: {
						[ -1 ]: {
							[ -4 ]: 1024,
							[ 0 ]: 4096
						},
						[ -3 ]: {
							[ -4 ]: 1024,
							[ 0 ]: 4096
						},
						[ 1 ]: {
							[ -2 ]: 2048,
							[ 2 ]: 512
						}
					}
				} as unknown as Changes<WithMatrix>;
				onChangeMock = jest.fn();
				setValue( _value, changes, onChangeMock );
			});
			afterAll(() => {
				_value.friends = origFriendsSlice;
				_value.matrix = origMatrixSlice;
			});
			test( 'maintains structural integrity of the subtree', () => {
				assertArray( _value.friends );
				assertArray( _value.matrix );
				_value.matrix.forEach( assertArray );
			} );
			test( 'updates value with new changes', () => {
				expect( _value.friends?.[ 0 ] ).toEqual( origFriendsSlice![ 0 ] ); // remains untouched
				expect( _value.friends?.[ 1 ].name.first ).toBe(( changes as SourceData ).friends[ 1 ].name.first );
				expect( _value.friends?.[ 2 ] ).toEqual(( changes as SourceData ).friends[ -1 ] );
				expect( _value.matrix ).toEqual([ // all matrix rows were updated
					[ 4096, 2, 3, 1024, 5, 6, 7 ],
					[ 1, 2, 512, 4, 5, 2048, 7 ],
					[ 4096, 2, 3, 1024, 5, 6, 7 ]
				]);
			} );
			test( 'recognizes update by negative indexing', () => {
				expect( value.friends?.[ 2 ] ).toEqual(( changes as SourceData ).friends[ -1 ] );
				// recognizes changes at _value.matrix[ -3 ]
				expect( _value.matrix[ 0 ] ).toEqual([ 4096, 2, 3, 1024, 5, 6, 7 ]);
				// recognizes changes at _value.matrix[ -1 ]
				expect( _value.matrix[ 2 ] ).toEqual([ 4096, 2, 3, 1024, 5, 6, 7 ]);
			} );
			test( 'notifies listeners of value changes', () => {
				expect( onChangeMock ).toHaveBeenCalledTimes( 1 );
				expect( onChangeMock ).toHaveBeenCalledWith({
					friends: [
						undefined,
						{ name: { first: 'Virginia' } },
						{ id: 5, name: {
							first: 'Kathy', last: 'Smith',
						} }
					],
					matrix: [
						[ 4096, undefined, undefined, 1024 ],
						[ undefined, undefined, 512, undefined, undefined, 2048 ],
						[ 4096, undefined, undefined, 1024 ]
					]
				}, [
					[ 'friends', -2, 'name', 'first' ],
					[ 'friends', -1, 'id' ],
					[ 'friends', -1, 'name', 'first' ],
					[ 'friends', -1, 'name', 'last' ],
					[ 'friends', 1, 'name', 'first' ],
					[ 'friends', 2, 'id' ],
					[ 'friends', 2, 'name', 'first' ],
					[ 'friends', 2, 'name', 'last' ],
					[ 'matrix', -3, -7 ],
					[ 'matrix', -3, -4 ],
					[ 'matrix', -3, 0 ],
					[ 'matrix', -3, 3 ],
					[ 'matrix', -2, -5 ],
					[ 'matrix', -2, -2 ],
					[ 'matrix', -2, 2 ],
					[ 'matrix', -2, 5 ],
					[ 'matrix', -1, -7 ],
					[ 'matrix', -1, -4 ],
					[ 'matrix', -1, 0 ],
					[ 'matrix', -1, 3 ],
					[ 'matrix', 0, -7 ],
					[ 'matrix', 0, -4 ],
					[ 'matrix', 0, 0 ],
					[ 'matrix', 0, 3 ],
					[ 'matrix', 1, -5 ],
					[ 'matrix', 1, -2 ],
					[ 'matrix', 1, 2 ],
					[ 'matrix', 1, 5 ],
					[ 'matrix', 2, -7 ],
					[ 'matrix', 2, -4 ],
					[ 'matrix', 2, 0 ],
					[ 'matrix', 2, 3 ]
				], [
					[ 'friends', 1, 'name', 'first' ], 
					[ 'friends', 2, 'id' ], 
					[ 'friends', 2, 'name', 'first' ], 
					[ 'friends', 2, 'name', 'last' ], 
					[ 'matrix', 1, 2 ],
					[ 'matrix', 1, 5 ],
					[ 'matrix', 2, 0 ],
					[ 'matrix', 2, 3 ],
					[ 'matrix', 0, 0 ],
					[ 'matrix', 0, 3 ]
				] );
			} );
		} );
		describe( 'using indexed object to create new array entry', () => {
			const _value = value as WithMatrix;
			let newColEntryIndex : number;
			let newFriendEntryIndex : number;
			let changes : Changes<WithMatrix>;
			let onChangeMock : jest.Mock;
			let origFriendsSlice : WithMatrix["friends"];
			let origMatrixSlice : WithMatrix["matrix"];
			beforeAll(() => {
				origFriendsSlice = clonedeep( value.friends );
				origMatrixSlice = clonedeep( _value.matrix );
				newColEntryIndex = 9;
				newFriendEntryIndex = origFriendsSlice.length + 2;
				changes = {
					friends: {
						[ newFriendEntryIndex ]: {
							id: newFriendEntryIndex,
							name: { first: 'Rudie', last: 'Carson' }
						}
					},
					matrix: {
						[ 1 ]: { [ newColEntryIndex ]: -96 },
						[ -3 ]: { [ newColEntryIndex ]: 64 },
					}
				} as unknown as Changes<WithMatrix>;
				onChangeMock = jest.fn();
				setValue( _value, changes, onChangeMock );
			});
			afterAll(() => {
				_value.friends = origFriendsSlice;
				_value.matrix = origMatrixSlice;
			});
			test( 'maintains structural integrity of the subtree', () => {
				assertArray( _value.friends );
				assertArray( _value.matrix );
				_value.matrix.forEach( assertArray );
			} );
			test( 'leaves existing items untouched', () => {
				origFriendsSlice.forEach(( friend, i ) => {
					expect( _value.friends?.[ i ] ).toEqual( friend );
				});
				origMatrixSlice.forEach(( row, i ) => {
					const _row = _value.matrix[ i ];
					row.forEach(( cell, j ) => {
						expect( _row[ j ] ).toEqual( cell );
					});
				});
			} );
			test( 'creates `undefined` entries for any unoccupied indexes leading the new entry', () => {
				for( let f = origFriendsSlice.length; f < newFriendEntryIndex; f++ ) {
					expect( _value.friends[ f ] ).toBeUndefined();
				}
				origMatrixSlice.forEach(( row, i ) => {
					for( let _row = _value.matrix[ i ], c = row.length; c < newColEntryIndex; c++ ) {
						expect( _row[ c ] ).toBeUndefined();
					}
				});
			} );
			test( 'places new entry at the referenced index', () => {
				expect( _value.friends?.[ newFriendEntryIndex ] ).toEqual(
					( changes as WithMatrix ).friends[ newFriendEntryIndex ]
				);
				expect( _value.matrix[ 0 ][ newColEntryIndex ] ).toEqual(
					( changes as WithMatrix ).matrix[ -3 ][ newColEntryIndex ]
				);
				expect( _value.matrix[ 1 ][ newColEntryIndex ] ).toBe(
					( changes as WithMatrix ).matrix[ 1 ][ newColEntryIndex ]);
				expect( _value.matrix[ 2 ][ newColEntryIndex ] ).toBeUndefined();
			} );
			test( 'notifies listeners of value changes with paths in asc. order', () => {
				expect( onChangeMock ).toHaveBeenCalledTimes( 1 );
				expect( onChangeMock ).toHaveBeenCalledWith({
					friends: [
						...( _value.friends as Array<unknown> ).slice( 0, -1 ),
						{
							id: 5,
							name: {
								first: 'Rudie',
								last: 'Carson',
							}
						}
					],
					matrix: [
						[ 1, 2, 3, 4, 5, 6, 7, undefined, undefined, 64 ],
						[ 1, 2, 3, 4, 5, 6, 7, undefined, undefined, -96 ],
					]
				}, [
					[ 'friends' ],
					[ 'matrix', -3 ],
					[ 'matrix', -2 ],
					[ 'matrix', 0 ],
					[ 'matrix', 1 ]
				], [
					[ 'friends' ], 
					[ 'matrix', 1 ],
					[ 'matrix', 0 ]
				] );
			} );
			test( 'reports affected slice as the whole array instead of the new index path', () => {
				const changedPaths = onChangeMock.mock.calls[ 0 ][ 1 ];
				expect( changedPaths ).not.toEqual([
					[ 'friends', newFriendEntryIndex ],
					[ 'matrix', 1, newColEntryIndex ],
					[ 'matrix', 0, newColEntryIndex ]
				]);
				expect( changedPaths ).toEqual([
					[ 'friends' ],
					[ 'matrix', -3 ],
					[ 'matrix', -2 ],
					[ 'matrix', 0 ],
					[ 'matrix', 1 ]
				]);
			} );
		} );
		describe( 'using indexed object resulting in no new change', () => {
			const _value = withMatrix();
			let changes : Changes<WithMatrix>;
			let onChangeMock : Listener;
			let origMatrixSlice : WithMatrix[ "matrix" ];
			let origPlacesSlice : WithMatrix[ "history" ][ "places" ];
			beforeAll(() => {
				origMatrixSlice = clonedeep( _value.matrix );
				origPlacesSlice = clonedeep( _value.history.places );
				changes = {
					history: {
						places: {
							[ 0 ]: {
								city: 'Topeka',
								year: '1997 - 2002'
							}
						}
					},
					matrix: { [ 0 ]: { [ -1 ]: 7 } }
				} as unknown as Changes<WithMatrix>;
				onChangeMock = jest.fn();
				setValue( _value, changes, onChangeMock );
			});
			afterAll(() => {
				_value.matrix = origMatrixSlice;
				_value.history.places = origPlacesSlice;
			});
			test( 'maintains structural integrity of the subtree', () => {
				assertArray( _value.history.places );
				assertArray( _value.matrix );
				_value.matrix.forEach( assertArray );
			} );
			test( 'leaves items untouched', () => {
				expect( _value.history.places ).toHaveLength( origPlacesSlice.length );
				origPlacesSlice.forEach(( p, i ) => {
					expect( _value.history.places[ i ] ).toEqual( p );
				});
				expect( _value.matrix ).toHaveLength( origMatrixSlice.length );
				origMatrixSlice.forEach(( row, i ) => {
					expect( _value.matrix[ i ] ).toEqual( row );
				});
			} );
			test( 'does not notify listeners due to no value changes', () => {
				expect( onChangeMock ).not.toHaveBeenCalled();
			} );
		} );
		describe( 'existing and incoming arrays of equal lengths', () => {
			let onChangeMock : jest.Mock;
			let value : WithMatrix;
			beforeAll(() => { onChangeMock = jest.fn() });
			beforeEach(() => { value = withMatrix() });
			afterEach(() => { onChangeMock.mockClear() });
			test( 'results in no change when equal', () => {
				const { friends, matrix } = value;
				setValue( value, { friends, matrix }, onChangeMock );
				expect( value.friends ).toBe( friends );
				expect( value.matrix ).toBe( matrix );
				expect( onChangeMock ).not.toHaveBeenCalled();
			} );
			test( 'results in no change when identical', () => {
				const { friends, matrix } = value;
				const friendsUpdate = clonedeep( value.friends );
				const matrixUpdate = clonedeep( value.matrix );
				setValue( value, {
					friends: friendsUpdate,
					matrix: matrixUpdate
				}, onChangeMock );
				expect( value.friends ).toBe( friends );
				expect( value.matrix ).toBe( matrix );
				expect( value.friends ).not.toBe( friendsUpdate );
				expect( value.matrix ).not.toBe( matrixUpdate );
				expect( value.friends ).toStrictEqual( friendsUpdate );
				expect( value.matrix ).toStrictEqual( matrixUpdate );
				expect( onChangeMock ).not.toHaveBeenCalled();
			} );
			describe( 'results in a merge of incoming into existing when non-identical', () => {
				test( 'for one-dim array', () => {
					const friends = clonedeep( value.friends ).reverse();
					setValue( value, { friends }, onChangeMock );
					expect( value.friends ).not.toBe( friends );
					expect( value.friends ).toStrictEqual( friends );
					expect( onChangeMock ).toHaveBeenCalled();
				} );
				test( 'for multi-dim array scenario', () => {
					const row2 = clonedeep( value.matrix[ 2 ] ).reverse();
					expect( value.matrix ).toStrictEqual([
						[ 1, 2, 3, 4, 5, 6, 7 ],
						[ 1, 2, 3, 4, 5, 6, 7 ],
						[ 1, 2, 3, 4, 5, 6, 7 ]
					]);
					setValue(
						value,
						{ matrix: { [ 2 ]: row2 } } as unknown as Changes<WithMatrix>,
						onChangeMock
					);
					expect( value.matrix ).toStrictEqual([
						[ 1, 2, 3, 4, 5, 6, 7 ],
						[ 1, 2, 3, 4, 5, 6, 7 ],
						row2 // <----
					]);
					expect( onChangeMock ).toHaveBeenCalled();
				} );
			} );
		} );
		describe( 'incoming array < existing array', () => {
			const _value = value as WithMatrix;
			let changes : Changes<WithMatrix>;
			let onChangeMock : jest.Mock;
			let origFriendsSlice : WithMatrix[ "friends" ];
			let origMatrixSlice : WithMatrix[ "matrix" ];
			beforeAll(() => {
				origFriendsSlice = clonedeep( _value.friends );
				origMatrixSlice = clonedeep( _value.matrix );
				changes = {
					friends: [ origFriendsSlice[ 2 ] ],
					matrix: {
						[ 1 ]: [ origMatrixSlice[ 1 ][ 1 ] ],
						[ -3 ]: [ origMatrixSlice[ 0 ][ 1 ] ]
					}
				} as unknown as typeof changes;
				onChangeMock = jest.fn();
				setValue( _value, changes, onChangeMock );
			});
			afterAll(() => {
				_value.friends = origFriendsSlice;
				_value.matrix = origMatrixSlice;
			});
			test( 'truncates existing array to new array size', () => {
				expect( _value.friends ).toHaveLength( 1 );
				expect( _value.matrix[ 0 ] ).toHaveLength( 1 );
				expect( _value.matrix[ 1 ] ).toHaveLength( 1 );
				expect( _value.friends.length ).toBeLessThan( origFriendsSlice.length );
				expect( _value.matrix[ 0 ].length ).toBeLessThan( origMatrixSlice[ 0 ].length );
				expect( _value.matrix[ 1 ].length ).toBeLessThan( origMatrixSlice[ 1 ].length );
				expect( _value.matrix[ 2 ] ).toHaveLength( origMatrixSlice[ 2 ].length );
			} );
			test( 'updates value with new changes', () => {
				expect( _value.friends ).toEqual(( changes as WithMatrix ).friends );
				expect( _value.matrix[ 0 ] ).toEqual([ origMatrixSlice[ 0 ][ 1 ] ]);
				expect( _value.matrix[ 1 ] ).toEqual([ origMatrixSlice[ 1 ][ 1 ] ]);
			} );
			test( 'notifies listeners of value changes with affected paths in asc. order', () => {
				expect( onChangeMock ).toHaveBeenCalledTimes( 1 );
				expect( onChangeMock ).toHaveBeenCalledWith({
					friends: [{
						id: 2,
						name: {
							first: 'Carey',
							last: 'Osborne'
						}
					}],
					matrix: [[ 2 ], [ 2 ]]
				}, [
					[ 'friends' ],
					[ 'matrix', -3 ],
					[ 'matrix', -2 ],
					[ 'matrix', 0 ],
					[ 'matrix', 1 ]
				], [
					[ 'friends' ], 
					[ 'matrix', 1 ],
					[ 'matrix', 0 ]
				] );
			} );
			test( 'reports affected slice as the whole array', () => {
				const changedPaths = onChangeMock.mock.calls[ 0 ][ 1 ];
				expect( changedPaths ).toEqual([
					[ 'friends' ],
					[ 'matrix', -3 ],
					[ 'matrix', -2 ],
					[ 'matrix', 0 ],
					[ 'matrix', 1 ]
				]);
			} );
		} );
		describe( 'incoming array is a subset of existing array', () => {
			const _value = value as WithMatrix;
			let changes : Changes<WithMatrix>;
			let onChangeMock : jest.Mock;
			let origFriendsSlice : WithMatrix[ "friends" ];
			let origMatrixSlice : WithMatrix[ "matrix" ];
			beforeAll(() => {
				origFriendsSlice = clonedeep( _value.friends );
				origMatrixSlice = clonedeep( _value.matrix );
				changes = {  // takes 1st 2 entries and omits the last
					friends: origFriendsSlice.slice( 0, 2 ),
					matrix: {
						[ -1 ]: origMatrixSlice[ 2 ].slice( 0, 2 ),
						[ 1 ]: origMatrixSlice[ 1 ].slice( 0, 2 )
					}
				} as unknown as typeof changes;
				onChangeMock = jest.fn();
				setValue( _value, changes, onChangeMock );
			});
			afterAll(() => {
				_value.friends = origFriendsSlice;
				_value.matrix = origMatrixSlice;
			});
			test( 'truncates existing array to new array size', () => {
				expect( _value.friends ).toHaveLength( 2 );
				expect( _value.matrix[ 1 ] ).toHaveLength( 2 );
				expect( _value.matrix[ 2 ] ).toHaveLength( 2 );
				expect( _value.friends.length ).toBeLessThan( origFriendsSlice.length );
				expect( _value.matrix[ 1 ].length ).toBeLessThan( origMatrixSlice[ 1 ].length );
				expect( _value.matrix[ 2 ].length ).toBeLessThan( origMatrixSlice[ 2 ].length );
			} );
			test( 'updates value with new changes', () => {
				expect( _value.friends ).toEqual( ( changes as WithMatrix ).friends );
				expect( _value.matrix[ 1 ] ).toEqual( ( changes as WithMatrix ).matrix[ 1 ] );
				expect( _value.matrix[ 2 ] ).toEqual( ( changes as WithMatrix ).matrix[ -1 ] );
			} );
			test( 'notifies listeners of the removed last entry with affected paths in asc. order', () => {
				expect( onChangeMock ).toHaveBeenCalledTimes( 1 );
				expect( onChangeMock ).toHaveBeenCalledWith({
					friends: [{
						id: 0, name: { first: 'Pollard', last: 'Hunter' }
					}, {
						id: 1, name: { first: 'Holly', last: 'Roberson' }
					}],
					matrix: [
						undefined,
						[ 1, 2 ],
						[ 1, 2 ]
					]
				}, [
					[ 'friends' ],
					[ 'matrix', -2 ],
					[ 'matrix', -1 ],
					[ 'matrix', 1 ],
					[ 'matrix', 2 ]
				], [
					[ 'friends' ],
					[ 'matrix', 1 ],
					[ 'matrix', 2 ]
				]);
			} );
			test( 'reports affected slice as the whole', () => {
				const changedPaths = onChangeMock.mock.calls[ 0 ][ 1 ];
				expect( changedPaths ).toEqual([
					[ 'friends' ],
					[ 'matrix', -2 ],
					[ 'matrix', -1 ],
					[ 'matrix', 1 ],
					[ 'matrix', 2 ]
				]);
			} );
		} );
		describe( 'incoming array > existing array', () => {
			describe( 'where incoming array is completely different from existing array', () => {
				const _value = value as WithMatrix;
				let changes : Changes<WithMatrix>;
				let onChangeMock : jest.Mock;
				let origFriendsSlice : WithMatrix[ "friends" ];
				let origMatrixSlice : WithMatrix[ "matrix" ];
				beforeAll(() => {
					origFriendsSlice = clonedeep( _value.friends );
					origMatrixSlice = clonedeep( _value.matrix );
					changes = {
						friends: Array.from({ length: 7 }, ( _, i ) => ({
							id: expect.any( Number ) as unknown as number,
							name: {
								first: expect.any( String ) as unknown as string,
								last: expect.any( String ) as unknown as string
							}
						})),
						matrix: {
							[ 0 ]: Array.from({ length: 16 }, ( _, i ) => 127 - i ),
							[ 1 ]: Array.from({ length: 16 }, ( _, i ) => 63 - i )
						}
					} as unknown as typeof changes;
					onChangeMock = jest.fn();
					setValue( _value, changes, onChangeMock );
				});
				afterAll(() => {
					_value.friends = origFriendsSlice;
					_value.matrix = origMatrixSlice;
				});
				test( 'increases existing array size to fit new array items', () => {
					expect( _value.friends ).toHaveLength(( changes as SourceData ).friends.length );
					expect( _value.matrix[ 0 ] ).toHaveLength(( changes as WithMatrix ).matrix[ 0 ].length );
					expect( _value.matrix[ 1 ] ).toHaveLength(( changes as WithMatrix ).matrix[ 1 ].length );
					expect( _value.friends.length ).toBeGreaterThan( origFriendsSlice.length );
					expect( _value.matrix[ 0 ].length ).toBeGreaterThan( origMatrixSlice[ 0 ].length );
					expect( _value.matrix[ 1 ].length ).toBeGreaterThan( origMatrixSlice[ 1 ].length );
				} );
				test( 'updates value with new changes', () => {
					expect( _value.friends ).toEqual(( changes as WithMatrix ).friends );
					expect( _value.matrix[ 0 ] ).toEqual(( changes as WithMatrix ).matrix[ 0 ] );
					expect( _value.matrix[ 1 ] ).toEqual(( changes as WithMatrix ).matrix[ 1 ] );
				} );
				test( 'notifies listeners of total value slice replacement with affected paths in asc. order', () => {
					const _changes = changes as WithMatrix;
					const replaced = {
						friends: _changes.friends,
						matrix: [
							_changes.matrix[ 0 ],
							_changes.matrix[ 1 ]
						]
					}
					expect( onChangeMock ).toHaveBeenCalledTimes( 1 );
					expect( onChangeMock ).toHaveBeenCalledWith( replaced, [
						[ 'friends' ],
						[ 'matrix', -3 ],
						[ 'matrix', -2 ],
						[ 'matrix', 0 ],
						[ 'matrix', 1 ]
					], [
						[ 'friends' ], 
						[ 'matrix', 0 ], 
						[ 'matrix', 1 ]
					] );
				} );
				test( 'reports affected slice as the whole array', () => {
					const changedPaths = onChangeMock.mock.calls[ 0 ][ 1 ];
					expect( changedPaths ).toEqual([
						[ 'friends' ],
						[ 'matrix', -3 ],
						[ 'matrix', -2 ],
						[ 'matrix', 0 ],
						[ 'matrix', 1 ]
					]);
				} );
			} );
			describe( 'where incoming array contains existing array entries at the matching indexes', () => {
				const _value = value as WithMatrix;
				let changes : WithMatrix;
				let onChangeMock : jest.Mock;

				let lastNewFriendEntry : WithMatrix[ "friends" ][ 0 ];
				let lastNewRow0Entry : WithMatrix[ "matrix" ][ 0 ][ 0 ];
				let lastNewRow1Entry : WithMatrix[ "matrix" ][ 1 ][ 0 ];

				let origFriendsSlice : WithMatrix[ "friends" ];
				let origRow0Slice : WithMatrix[ "matrix" ][ 0 ];
				let origRow1Slice : WithMatrix[ "matrix" ][ 1 ];

				let originalNewFriendEntry0 : WithMatrix[ "friends" ][ 0 ];
				let originalNewRow0Entry0 : WithMatrix[ "matrix" ][ 0 ][ 0 ];
				let originalNewRow1Entry0 : WithMatrix[ "matrix" ][ 1 ][ 0 ];

				let originalNewFriendEntry1 : WithMatrix[ "friends" ][ 0 ];
				let originalNewRow0Entry1 : WithMatrix[ "matrix" ][ 0 ][ 0 ];
				let originalNewRow1Entry1 : WithMatrix[ "matrix" ][ 1 ][ 0 ];

				beforeAll(() => {
					origFriendsSlice = clonedeep( _value.friends );
					origRow0Slice = clonedeep( _value.matrix[ 0 ] );
					origRow1Slice = clonedeep( _value.matrix[ 1 ] );

					originalNewFriendEntry0 = {
						id: 15,
						name: {
							first: 'Sue',
							last: 'Jones'
						}
					};
					originalNewRow0Entry0 = 256;
					originalNewRow1Entry0 = 128;

					originalNewFriendEntry1 = {
						id: expect.any( Number ) as unknown as number,
						name: {
							first: expect.any( String ) as unknown as string,
							last: expect.any( String ) as unknown as string
						}
					};
					originalNewRow0Entry1 = 64;
					originalNewRow1Entry1 = 512;

					lastNewFriendEntry = origFriendsSlice[ 0 ];
					lastNewRow0Entry = origRow0Slice[ 0 ];
					lastNewRow1Entry = origRow1Slice[ 0 ];

					changes = {
						friends: clonedeep( origFriendsSlice ),
						matrix: {
							[ -3 ]: clonedeep( origRow0Slice ),
							[ 1 ]: clonedeep( origRow1Slice )
						}
					} as unknown as typeof changes;

					changes.friends[ 0 ] = originalNewFriendEntry0;
					changes.matrix[ -3 ][ 0 ] = originalNewRow0Entry0;
					changes.matrix[ 1 ][ 0 ] = originalNewRow1Entry0;

					changes.friends.push( originalNewFriendEntry1 );
					changes.matrix[ -3 ].push( originalNewRow0Entry1 );
					changes.matrix[ 1 ].push( originalNewRow1Entry1 );

					changes.friends.push( lastNewFriendEntry );
					changes.matrix[ -3 ].push( lastNewRow0Entry );
					changes.matrix[ 1 ].push( lastNewRow1Entry );

					onChangeMock = jest.fn();
					setValue( _value, changes, onChangeMock );
				});
				afterAll(() => {
					_value.friends = origFriendsSlice;
					_value.matrix[ 0 ] = origRow0Slice;
					_value.matrix[ 1 ] = origRow1Slice;
				});
				test( 'increases existing array size to fit new array items', () => {
					expect( _value.friends ).toHaveLength( changes.friends.length );
					expect( _value.matrix[ 0 ] ).toHaveLength( changes.matrix[ -3 ].length );
					expect( _value.matrix[ 1 ] ).toHaveLength( changes.matrix[ 1 ].length );

					expect( _value.friends.length ).toBeGreaterThan( origFriendsSlice.length );
					expect( _value.matrix[ 0 ].length ).toBeGreaterThan( origRow0Slice.length );
					expect( _value.matrix[ 1 ].length ).toBeGreaterThan( origRow1Slice.length );
				} );
				test( 'updates value with new changes', () => {
					expect( _value.friends ).toEqual( changes.friends );
					expect( _value.matrix[ 0 ] ).toEqual( changes.matrix[ -3 ] );
					expect( _value.matrix[ 1 ] ).toEqual( changes.matrix[ 1 ] );
				} );
				test( 'maintains 2nd and 3rd elements from previous array', () => {
					expect( _value.friends[ 0 ] ).not.toEqual( origFriendsSlice[ 0 ] );
					expect( _value.matrix[ 0 ][ 0 ] ).not.toEqual( origRow0Slice[ 0 ] );
					expect( _value.matrix[ 1 ][ 0 ] ).not.toEqual( origRow1Slice[ 0 ] );

					expect( _value.friends[ 1 ] ).toEqual( origFriendsSlice[ 1 ] );
					expect( _value.matrix[ 0 ][ 1 ] ).toEqual( origRow0Slice[ 1 ] );
					expect( _value.matrix[ 1 ][ 1 ] ).toEqual( origRow1Slice[ 1 ] );

					expect( _value.friends[ 2 ] ).toEqual( origFriendsSlice[ 2 ] );
					expect( _value.matrix[ 0 ][ 2 ] ).toEqual( origRow0Slice[ 2 ] );
					expect( _value.matrix[ 1 ][ 2 ] ).toEqual( origRow1Slice[ 2 ] );
				} );
				test( 'notifies listeners of updated array entries with affected paths in asc. order', () => {
					expect( onChangeMock ).toHaveBeenCalledTimes( 1 );
					expect( onChangeMock ).toHaveBeenCalledWith({
						friends: [
							{ id: 15, name: { first: 'Sue', last: 'Jones' } },
							{ id: 1, name: { first: 'Holly', last: 'Roberson' } },
							{ id: 2, name: { first: 'Carey', last: 'Osborne' } },
							{ id: expect.any( Number ), name: {
								first: expect.any( String ),
								last: expect.any( String )
							} },
							{ id: 0, name: { first: 'Pollard', last: 'Hunter' } }
						],
						matrix: [
							[ 256, 2, 3, 4, 5, 6, 7, 64, 1 ],
							[ 128, 2, 3, 4, 5, 6, 7, 512, 1 ]
						]
					}, [
						[ 'friends' ],
						[ 'matrix', -3 ],
						[ 'matrix',-2 ],
						[ 'matrix', 0 ],
						[ 'matrix', 1 ]
					], [
						[ 'friends' ],
						[ 'matrix', 1 ],
						[ 'matrix', 0 ]
					] );
				} );
				test( 'reports affected slice as the whole array', () => {
					const changedPaths = onChangeMock.mock.calls[ 0 ][ 1 ];
					expect( changedPaths ).toEqual([
						[ 'friends' ],
						[ 'matrix', -3 ],
						[ 'matrix',-2 ],
						[ 'matrix', 0 ],
						[ 'matrix', 1 ]
					]);
				} );
			} );
		} );
	} );
	describe( 'summary setValue', () => {
		let value : WithMatrix;
		beforeAll(() => { value = withMatrix() });
		describe( `by the '${ CLEAR_TAG }' tag property key`, () => {
			test( 'sets the entire value to its default value', () => {
				let value : Value = createSourceData();
				setValue( value, CLEAR_TAG  as Changes<Value> );
				expect( value ).toEqual({});
				value = createSourceData();
				setValue( value, { [ CLEAR_TAG ]: expect.anything() }  as Changes<Value> );
				expect( value ).toEqual({});
			} );
			test( 'sets value slices to default values', () => {
				const _value = {
					...withMatrix(),
					nullableDefaultTester: new Map(),
					strs: [ 'zero', 'one', 'two', 'three' ]
				};
				setValue(
					_value,
					{
						company: CLEAR_TAG,
						friends: { 1: CLEAR_TAG },
						history: { places: [ CLEAR_TAG, CLEAR_TAG ] },
						matrix: {
							[ 0 ]: CLEAR_TAG,
							[ 1 ]: [ CLEAR_TAG ],
							[ -1 ]: {
								[ 3 ]: CLEAR_TAG
							}
						},
						name: CLEAR_TAG,
						nullableDefaultTester: CLEAR_TAG,
						phone: CLEAR_TAG,
						strs: [ CLEAR_TAG ],
						tags: CLEAR_TAG
					} as unknown as Changes<typeof _value>
				);
				expect( _value ).toEqual({
					..._value,
					company: '',
					friends: [ _value.friends[ 0 ], {}, _value.friends[ 2 ] ],
					history: { places: [ {}, {} ] },
					matrix: [
						[],
						[ null ],
						[ 1, 2, 3, null, 5, 6, 7 ]
					],
					name: {},
					nullableDefaultTester: null,
					phone: {},
					strs: [ '' ],
					tags: []
				});
			} );
			test( 'also sets host property to default when present as a key in that property', () => {
				const _value : WithMatrix = withMatrix();
				setValue( _value, {
					company: { [ CLEAR_TAG ]: expect.anything() },
					friends: { 1: { [ CLEAR_TAG ]: expect.anything() } },
					history: {
						places: {
							0: { [ CLEAR_TAG ]: expect.anything() },
							1: { [ CLEAR_TAG ]: expect.anything() }
						}
					},
					matrix: {
						[ -2 ]: {
							[ CLEAR_TAG ]: expect.anything(),
							[ 3 ]: 256
						}
					},
					name: { [ CLEAR_TAG ]: expect.anything() },
					phone: { [ CLEAR_TAG ]: expect.anything(), ...value.phone },
					tags: { [ CLEAR_TAG ]: expect.anything() }
				} as unknown as WithMatrix );
				expect( _value ).toEqual({
					...value,
					company: '',
					friends: [ value.friends[ 0 ], {}, value.friends[ 2 ] ],
					history: { places: [ {}, {}, value.history.places[ 2 ] ] },
					matrix: [ value.matrix[ 0 ], [], value.matrix[ 2 ] ],
					name: {},
					phone: {},
					tags: []
				});
			} );
			test( 'ignores non-existent properties', () => {
				const _value = withMatrix();
				const onChangeMock = jest.fn();
				setValue(
					_value,
					{ testing: CLEAR_TAG } as Changes<Value>,
					onChangeMock
				);
				expect( _value ).toEqual( value );
				expect( onChangeMock ).not.toHaveBeenCalled();
			} );
			test( 'ignores undefined & properties already at their default values', () => {
				const onChangeMock = jest.fn();
				const _value = {
					...createSourceData(),
					friends: [],
					matrix: [
						[ 1, 2, 3, null, 5, 6 ],
						[],
						[ 1, undefined, 3, 4, 5, 6 ]
					],
					name: {},
					nilValuesTester: {
						_null: null,
						_undefined: undefined
					}
				};
				const _value2 = clonedeep( _value );
				setValue(
					_value,
					{
						friends: CLEAR_TAG,
						matrix: {
							[ -3 ]: { [ -3 ]: CLEAR_TAG },
							[ -1 ]: { [ 1 ]: CLEAR_TAG },
							[ 1 ]: CLEAR_TAG
						},
						name: CLEAR_TAG,
						nilValuesTester: {
							_null: CLEAR_TAG,
							_undefined: CLEAR_TAG
						}
					} as unknown as Changes<typeof _value>,
					onChangeMock
				);
				expect( _value ).toStrictEqual( _value2 );
				expect( onChangeMock ).not.toHaveBeenCalled();
			} );
		} );
		describe( `by the '${ DELETE_TAG }' tag property key`, () => {
			test( 'removes all listed top level properties', () => {
				const value = createSourceData();
				const removedKeys = [ '_id', 'address', 'friends', 'picture' ];
				setValue( value, { [ DELETE_TAG ]: removedKeys } as Changes<Value> );
				expect( removedKeys.every( k => !( k in value ) ) ).toBe( true );
			} );
			test( 'removes all listed properties', () => {
				const _value : WithMatrix = withMatrix();
				setValue( _value, {
					friends: { [ DELETE_TAG ]: [ 0, 2 ] },
					matrix: { [ -2 ]: { [ DELETE_TAG ]: [ 0, 1, 2, 3, 4 ] } },
					name: { [ DELETE_TAG ]: [ 'first', 'last' ] },
					phone: { [ DELETE_TAG ]: [ 'area', 'country', 'line' ] },
					tags: { [ DELETE_TAG ]: [ 0, 1, 2, 3, 6 ] }
				} as unknown as WithMatrix );
				expect( _value ).toEqual({
					...value,
					friends: [ value.friends[ 1 ] ],
					matrix: [
						value.matrix[ 0 ],
						[ 6, 7 ],
						value.matrix[ 2 ],
					],
					name: {},
					phone: { local: value.phone.local },
					tags: [ value.tags[ 4 ], value.tags[ 5 ] ]
				});
			} );
			test( 'removes all listed properties from an element and replaces the array with the element', () => {
				const _value = withMatrix();
				setValue(
					_value,
					{
						friends: [
							{ [ DELETE_TAG ]: [ 'name' ] }
						],
						history: {
							places: [
								value.history.places[ 0 ],
								{ [ DELETE_TAG ]: [ 'country', 'year' ] }
							]
						},
						matrix: [{ [ DELETE_TAG ]: [ -1, -2, -3, -4 ] }]
					} as unknown as WithMatrix
				);
				expect( _value ).toEqual({
					...value,
					friends: [{ id: value.friends[ 0 ].id }],
					history: {
						places: [ value.history.places[ 0 ], {
							city: value.history.places[ 1 ].city,
							state: value.history.places[ 1 ].state
						} ]
					},
					matrix: [
						[ 1, 2, 3 ]
					]
				});
			} );
			test( `throws \`TypeError\` when \`${ DELETE_TAG }\` property value is not an array`, () => {
				const v : WithMatrix = withMatrix();
				expect(() => setValue( v, { company: {  [ DELETE_TAG ]: 'anything' } } )).toThrow( TypeError );
				expect(() => setValue( v, {
					friends: { 1: { [ DELETE_TAG ]: 'id' } }
				} as unknown as WithMatrix ) ).toThrow( TypeError );
				expect(() => setValue( v, {
					matrix: { [ -3 ]: { [ DELETE_TAG ]: 2 } }
				} as unknown as WithMatrix ) ).toThrow( TypeError );
				expect(() => setValue( v, {
					name: { [ DELETE_TAG ]: 'first' }
				} as unknown as WithMatrix ) ).toThrow( TypeError );
				expect(() => setValue( v, {
					phone: { [ DELETE_TAG ]: 'area' }
				} as unknown as WithMatrix ) ).toThrow( TypeError );
				expect(() => setValue( v, {
					tags: { [ DELETE_TAG ]: 6 }
				} as unknown as WithMatrix ) ).toThrow( TypeError );
			} );
			test( `ignores non-existent property keys in the \`${ DELETE_TAG }\` property value`, () => {
				const onChangeMock = jest.fn();
				const _value : WithMatrix = withMatrix();
				setValue( _value, {
					friends: { [ DELETE_TAG ]: [ -9, 55, 'test' ] },
					matrix: { [ -1 ]: { [ DELETE_TAG ]: [ 1005 ] } },
					name: { [ DELETE_TAG ]: [ 'suffix' ] },
					phone: { [ DELETE_TAG ]: [ 'extension', 'isp' ] },
					tags: { [ DELETE_TAG ]: [ 101, 9, 30, 62 ] }
				} as unknown as WithMatrix, onChangeMock );
				expect( _value ).toEqual( value );
				expect( onChangeMock ).not.toHaveBeenCalled();
			} );
			test( `ignores \`${ DELETE_TAG }\` property with empty array value`, () => {
				const onChangeMock = jest.fn();
				const _value : WithMatrix = withMatrix();
				setValue( _value, {
					friends: { [ DELETE_TAG ]: [] },
					matrix: { [ 2 ]: { [ DELETE_TAG ]: [] } },
					name: { [ DELETE_TAG ]: [] },
					phone: { [ DELETE_TAG ]: [] },
					tags: { [ DELETE_TAG ]: [] }
				} as unknown as WithMatrix , onChangeMock );
				expect( _value ).toEqual( value );
				expect( onChangeMock ).not.toHaveBeenCalled();
			} );
		} );
		describe( `by the '${ MOVE_TAG }' tag property key`, () => {
			let value : WithMatrix;
			beforeAll(() => { value = withMatrix() });
			test( 'moves contiguous array items(s) from one index to another', () => {
				const _value : WithMatrix = withMatrix();
				setValue( _value, {
					friends: { [ MOVE_TAG ]: [ 2, 1 ] },
					matrix: { [ 0 ]: { [ MOVE_TAG ]: [ 0, 1, 2 ] } },
					tags: { [ MOVE_TAG ]: [ 3, 5, 3 ] }
				} as unknown as WithMatrix );
				expect( _value ).toEqual({
					...value,
					friends: [ 0, 2, 1 ].map( i => value.friends[ i ] ),
					matrix: [
						[ 3, 1, 2, 4, 5, 6, 7 ],
						...value.matrix.slice( 1 )
					],
					tags: [ 0, 1, 2, 6, 3, 4, 5 ].map( i => value.tags[ i ] )
				});
			} );
			test( 'only updates value slices of the array type', () => {
				const _value : Value = withMatrix();
				setValue( _value, {
					company: { [ MOVE_TAG ]: [ 0, 2 ] }, // non-array `company` value will be ignored
					friends: { [ MOVE_TAG ]: [ 0, 2 ] }
				} );
				expect( _value ).toEqual({ ...value, friends: [ 1, 2, 0 ].map( i => value.friends[ i ] ) });
			} );
			describe( 'non-optional argument type validation', () => {
				test( 'only accepts an array value consisting of at least two integers', () => expect(
					() => {
						const v : Value = createSourceData();
						setValue( v, { friends: { [ MOVE_TAG ]: [ 0, 1 ] } } );
					}
				).not.toThrow( TypeError ) );
				test.each([
					[ null ], [ undefined ], [ '' ], [ 'test' ], [ {} ], [ { test: expect.anything() } ],
					[ true ], [ [] ], [ [ 3 ] ], [ [ true, true ] ], [ [ 4, true ] ], [ [ 1.2, 0.5 ] ],
					[ { 0: 2, 1: 1 } ]
				])( 'throws `TypeError` for arguments fitting this description: %p', args => expect(
					() => setValue( value, {
						friends: {
							[ MOVE_TAG ]: args
						} as unknown as  SourceData[ "friends" ] 
					} as Changes<Value> )
				).toThrow( TypeError ) );
			} );
			describe( 'optional third argumemt', () => {
				test( 'accepts a positive integer value for number of contiguous elements to move', () => {
					const _value : Value = withMatrix();
					setValue( _value, { friends: { [ MOVE_TAG ]: [ 0, 2, 2 ] } } );
					expect( _value ).toEqual({
						...value,
						friends: [ 2, 0, 1 ].map( i => value.friends[ i ] )
					});
				} );
				test.each([
					[ 'negative integers', -2 ], [ 'zero', 0 ], [ 'fractions', 0.5 ],
					[ 'non-integer values', true ], [ 'non-numeric values', '2' ]
				])( 'ignores %p', ( desc, numItems ) => {
					const _value : Value = withMatrix();
					const onChangeMock = jest.fn();
					setValue( _value, { friends: { [ MOVE_TAG ]: [ 0, 2, numItems ] } }, onChangeMock );
					expect( _value ).toEqual( value );
					expect( onChangeMock ).not.toHaveBeenCalled();
				} );
				test( 'moves contiguous elements from fromIndex to end of array when argument value exceeds array length', () => {
					const _value : Value = withMatrix();
					setValue( _value, { friends: { [ MOVE_TAG ]: [ 1, 0, 3 ] } } );
					expect( _value ).toEqual({
						...value,
						friends: [ 1, 2, 0 ].map( i => value.friends[ i ] )
					});
				} );
			} );
			describe( 'counting from end of value array', () => {
				let value : SourceData;
				let calcExpected : ( indexes : Array<number> ) => SourceData;
				beforeAll(() => {
					value = createSourceData();
					calcExpected = indexes => ({
						...value,
						friends: indexes.map( i => value.friends[ i ] )
					});
				});
				test.each([
					[ -1, 0, [ 2, 0, 1 ] ],
					[ 2, -2, [ 0, 2, 1 ] ],
					[ -2, -1, [ 0, 2, 1 ] ]
				])( 'accepts negative index in args %d and %d', ( from, to, expectedIndexes ) => {
					const _value : Value = createSourceData();
					setValue( _value, { friends: { [ MOVE_TAG ]: [ from, to ] } } );
					expect( _value ).toEqual( calcExpected( expectedIndexes ) );
				} );
			} );
			describe( 'case for non-existent properties', () => {
				let _value : SourceData;
				let onChangeMock : jest.Mock;
				beforeAll(() => {
					_value = withMatrix();
					onChangeMock = jest.fn();
					setValue(
						_value,
						{ testing: { [ MOVE_TAG ]: [ 1, 1 ] } } as Changes<Value>,
						onChangeMock
					);
				});
				test( 'creates new entries for non-existent properties', () => {
					expect( _value ).toEqual({ ...value, testing: [] });
				} );
				test( 'does trigger change notification - no move took place', () => {
					expect( onChangeMock ).not.toHaveBeenCalled();
				} );
			} );
			test( 'ignores move requests from same index to same index', () => {
				const _value : Value = withMatrix();
				const onChangeMock = jest.fn();
				setValue( _value, { tags: { [ MOVE_TAG ]: [ 1, 1 ] } }, onChangeMock );
				expect( _value ).toEqual( value );
				expect( onChangeMock ).not.toHaveBeenCalled();
			} );
		} );
		describe( `by the '${ PUSH_TAG }' tag property key`, () => {
			let value : WithMatrix;
			let newItems : Array<any>;
			beforeAll(() => {
				newItems = [ expect.anything(), expect.anything() ];
				value = withMatrix();
			});
			test( 'appends values at the end of value array property', () => {
				const _value = withMatrix();
				setValue( _value, {
					friends: { [ PUSH_TAG ]: newItems },
					matrix: { [ 1 ]: { [ PUSH_TAG ]: newItems } },
					tags: { [ PUSH_TAG ]: newItems }
				} as unknown as WithMatrix );
				expect( _value ).toEqual({
					...value,
					friends: [ ...value.friends, ...newItems ],
					matrix: [
						value.matrix[ 0 ],
						[ ...value.matrix[ 1 ], ...newItems ],
						value.matrix[ 2 ]
					],
					tags: [ ...value.tags, ...newItems ]
				});
			} );
			test( 'only updates value slices of the array type', () => {
				const _value : Value = withMatrix();
				setValue( _value, {
					company: { [ PUSH_TAG ]: newItems }, // non-array `company` value will be ignored
					friends: { [ PUSH_TAG ]: newItems }
				} );
				expect( _value ).toEqual({
					...value,
					friends: [
						...value.friends,
						...newItems
					]
				});
			} );
			describe( 'non-optional argument type validation', () => {
				test( 'only accepts an array value', () => expect(() => {
					const v : Value = createSourceData();
					setValue( v, { friends: { [ PUSH_TAG ]: [] } } )
				}).not.toThrow( TypeError ) );
				test.each([
					[ null ], [ undefined ], [ '' ], [ 'test' ], [ {} ],
					[ { test: expect.anything() } ], [ true ], [ { 0: 2, 1: 1 } ]
				])( 'throws `TypeError` for arguments fitting this description: %p', args => expect(
					() => setValue( value, {
						friends: {
							[ PUSH_TAG ]: args
						} as unknown as SourceData[ "friends" ]
					} as Changes<Value> )
				).toThrow( TypeError ) );
			} );
			test( 'ignores empty array argument', () => {
				const _value : Value = withMatrix();
				const onChangeMock = jest.fn();
				setValue( _value, { tags: { [ PUSH_TAG ]: [] } }, onChangeMock );
				expect( _value ).toEqual( value );
				expect( onChangeMock ).not.toHaveBeenCalled();
			} );
			test( 'creates new entries for non-existent properties', () => {
				const _value = withMatrix();
				const onChangeMock = jest.fn();
				setValue(
					_value,
					{ testing: { [ PUSH_TAG ]: newItems } } as Changes<Value>,
					onChangeMock
				);
				expect( _value ).toEqual({ ...value, testing: newItems });
				expect( onChangeMock ).toHaveBeenCalled();
			} );
		} );
		describe( `by the '${ REPLACE_TAG }' tag property key`, () => {
			test( 'adds new and replaces existing referenced top level properties', () => {
				const _value = withMatrix();
				const valueReplacement = {
					averageScore: 87, // new
					// existing
					isActive: expect.any( Boolean ),
					name: expect.any( Object ),
					registered: expect.any( Object ),
					// new
					test1: expect.anything(),
					test2: expect.anything(),
					test3: expect.anything(),
					test4: expect.anything(),
					zone: 33
				};
				setValue(
					_value,
					{ [ REPLACE_TAG ]: valueReplacement } as Changes<Value>
				);
				expect( _value ).toEqual( valueReplacement );
			});
			test( 'replaces properties with new value', () => {
				const _value = withMatrix();
				const newValues = {
					company: 'TEST_COMPANY',
					friends: 'NEW TEST FRIENDS',
					matrix: [
						value.matrix[ 0 ],
						value.matrix[ 1 ],
						'NEW MATRIX ROW OVERRIDE'
					],
					name: { first: 'Priscilla', middle: 'Samantha', last: 'Williams' },
					phone: {},
					tags: []
				};
				setValue( _value, {
					company: { [ REPLACE_TAG ]: newValues.company },
					friends: { [ REPLACE_TAG ]: newValues.friends },
					matrix: { [ 2 ]: { [ REPLACE_TAG ]: newValues.matrix[ 2 ] } },
					name: { [ REPLACE_TAG ]: newValues.name },
					phone: { [ REPLACE_TAG ]: newValues.phone },
					tags: { [ REPLACE_TAG ]: newValues.tags }
				} as unknown as WithMatrix );
				expect( _value ).toEqual({ ...value, ...newValues });
			} );
			test( 'adds new values to property when specified', () => {
				const _value = withMatrix();
				const newValues = {
					company: 'TEST_COMPANY',
					friends: 'NEW TEST FRIENDS',
					name: { first: 'Priscilla', middle: 'Samantha', last: 'Williams' },
					phone: { extension: 'x456' }, // ADDING `extension` to value.phone
					tags: []
				};
				setValue( _value, {
					company: { [ REPLACE_TAG ]: newValues.company },
					friends: { [ REPLACE_TAG ]: newValues.friends },
					name: { [ REPLACE_TAG ]: newValues.name },
					phone: { extension: { [ REPLACE_TAG ]: newValues.phone.extension } },
					tags: { [ REPLACE_TAG ]: newValues.tags }
				} as unknown as WithMatrix );
				const expected = { ...value, ...newValues };
				expected.phone = { ...value.phone, extension: newValues.phone.extension };
				expect( _value ).toEqual( expected );
			} );
			test( 'ignores attempts to replace with identical values', () => {
				const _value : Value = withMatrix();
				const onChangeMock = jest.fn();
				setValue( _value, {
					friends: { [ REPLACE_TAG ]: value.friends },
					tags: { [ REPLACE_TAG ]: value.tags }
				}, onChangeMock );
				expect( _value ).toEqual( value );
				expect( onChangeMock ).not.toHaveBeenCalled();
			} );
			test( 'adds new properties for attmepts to replace non-existent properties', () => {
				const _value = withMatrix();
				const onChangeMock = jest.fn();
				setValue(
					_value,
					{ testing: { [ REPLACE_TAG ]: expect.anything() } } as Changes<Value>,
					onChangeMock
				);
				expect( _value ).toEqual({ ...value, testing: expect.anything() });
				expect( onChangeMock ).toHaveBeenCalled();
			} );
		} );
		describe( `by the '${ SET_TAG }' tag property key`, () => {
			let newPhone : SourceData[ "phone" ];
			let newTag0 : SourceData[ "tags" ][ 0 ];
			beforeAll(() => {
				newPhone = { area: '312', line: '1212', local: '644' } as SourceData[ "phone" ];
				newTag0 = 'first item';
			});
			test( 'replaces value slice with new value', () => {
				const _value = withMatrix();
				setValue(
					_value,
					{
						phone: { [ SET_TAG ]: newPhone },
						tags: [ { [ SET_TAG ]: newTag0 }, ..._value.tags ]
					} as unknown as Changes<Value>
				);
				expect( _value ).toEqual({
					...value,
					phone: newPhone,
					tags: [ newTag0, ...value.tags ]
				});
			} );
			describe( 'concerning values data type', () => {
				test( 'allows replacing atomic value slice with composite values', () => {
					const _value = withMatrix();
					const newInfo = { value: false, reason: expect.anything() };
					setValue( _value, {	isActive: { [ SET_TAG ]: newInfo } } );
					expect( _value ).toEqual({ ...value, isActive: newInfo })
				} );
				test( 'allows replacing composite value slice with atomic values', () => {
					const _value : Value = withMatrix();
					const phoneNumber = 'TEST PHONE NUMBER';
					setValue( _value, {	phone: { [ SET_TAG ]: phoneNumber } } );
					expect( _value ).toEqual({ ...value, phone: phoneNumber })
				} );
			} );
			describe( 'using compute function', () => {
				let _value : SourceData;
				let phoneArg : SourceData[ "phone" ];
				let newPropArg : unknown;
				beforeAll(() => {
					_value = withMatrix();
					setValue( _value, {
						phone: {
							[ SET_TAG ]( s : SourceData[ "phone" ] ){
								phoneArg = s;
								return newPhone;
							}
						},
						newProp: {
							[ SET_TAG ]( s : unknown ){
								newPropArg = s;
								return s;
							}
						}
					} as Changes<Value> );
				});
				test( 'replaces value slice with the return value', () => {
					expect( _value ).toEqual({ ...value, newProp: newPropArg, phone: newPhone });
				} );
				test( 'supplies currently held value slice value as argument', () => {
					expect( newPropArg ).toBeUndefined();
					expect( phoneArg ).not.toBe( _value.phone );
					expect( phoneArg ).toStrictEqual( value.phone );
				} );
			} );
			describe( 'setting referenced top level properties', () => {
				let _value : SourceData;
				let valueReplacement : {};
				beforeAll(() => {
					valueReplacement = {
						averageScore: 87, // new
						// existing
						isActive: expect.any( Boolean ),
						name: expect.any( Object ),
						registered: expect.any( Object ),
						// new
						test1: expect.anything(),
						test2: expect.anything(),
						test3: expect.anything(),
						test4: expect.anything(),
						zone: 33
					};
				});
				test( 'accepts ready-to-set data', () => {
					_value = withMatrix();
					setValue( _value, { [ SET_TAG ]: valueReplacement } as Changes<Value> );
					expect( _value ).toEqual( valueReplacement );
				});
				describe( 'using compute function', () => {
					let arg : unknown;
					beforeAll(() => {
						_value = withMatrix();
						setValue( _value, {
							[ SET_TAG ]( s :unknown ){
								arg = s;
								return valueReplacement;
							}
						} as Changes<Value> );
					});
					test( 'accepts the function return value', () => {
						expect( _value ).toEqual( valueReplacement );
					} );
					test( 'supplies currently held value value as argument', () => {
						expect( arg ).not.toBe( _value );
						expect( arg ).toStrictEqual( value );
					} );
				} );
			});
			test( 'replaces properties with new value', () => {
				const _value = withMatrix();
				const newValues = {
					company: 'TEST_COMPANY',
					friends: 'NEW TEST FRIENDS',
					matrix: [
						[ 1, 2, 3, 5_000_000, 5, 6, 7 ],
						...value.matrix.slice( 1 )
					],
					name: { first: 'Priscilla', middle: 'Samantha', last: 'Williams' },
					phone: {},
					tags: []
				};
				setValue( _value, {
					company: { [ SET_TAG ]: newValues.company },
					friends: { [ SET_TAG ]: newValues.friends },
					matrix: {
						[ -3 ]: {
							[ 3 ]: {
								[ SET_TAG ]: () => newValues.matrix[ 0 ][ 3 ]
							}
						}
					},
					name: { [ SET_TAG ]: newValues.name },
					phone: { [ SET_TAG ]: newValues.phone },
					tags: { [ SET_TAG ]: newValues.tags }
				} as unknown as WithMatrix );
				expect( _value ).toEqual({ ...value, ...newValues });
			} );
			test( 'adds new values to property when specified', () => {
				const _value : Value = withMatrix();
				const newValues = {
					company: 'TEST_COMPANY',
					friends: 'NEW TEST FRIENDS',
					name: { first: 'Priscilla', middle: 'Samantha', last: 'Williams' },
					phone: { extension: 'x456' }, // ADDING `extension` to value.phone
					tags: ( t : Array<string> ) => t.length > 3 ? t.slice( -2 ) : t
				};
				setValue( _value, {
					company: { [ SET_TAG ]: newValues.company },
					friends: { [ SET_TAG ]: newValues.friends },
					name: { [ SET_TAG ]: newValues.name },
					phone: { extension: { [ SET_TAG ]: newValues.phone.extension } },
					tags: { [ SET_TAG ]: newValues.tags }
				});
				const expected = { ...value, ...newValues, tags: value.tags.slice( -2 ) };
				expected.phone = { ...value.phone, extension: newValues.phone.extension };
				expect( _value ).toEqual( expected );
			} );
			test( 'ignores attempts to replace with identical values', () => {
				const _value : Value = withMatrix();
				const onChangeMock = jest.fn();
				setValue( _value, {
					friends: { [ SET_TAG ]: value.friends },
					tags: { [ SET_TAG ]: value.tags }
				}, onChangeMock );
				expect( _value ).toEqual( value );
				expect( onChangeMock ).not.toHaveBeenCalled();
			} );
			test( 'adds new properties for attmepts to replace non-existent properties', () => {
				const _value = withMatrix();
				const onChangeMock = jest.fn();
				setValue(
					_value,
					{ testing: { [ SET_TAG ]: expect.anything() } } as Changes<Value>,
					onChangeMock
				);
				expect( _value ).toEqual({ ...value, testing: expect.anything() });
				expect( onChangeMock ).toHaveBeenCalled();
			} );
		} );
		describe( `by the '${ SPLICE_TAG }' tag property key`, () => {
			let value : SourceData;
			let newItems : Array<any>;
			// "x" arrayIndex entry signifies when to insert new item values into expected array.
			let computeExpectedArray : (
				field: keyof SourceData,
				indexPositions: Array<number|"x">,
				newItems: Array<unknown>
			) => Array<unknown>;
			beforeAll(() => {
				newItems = [ expect.anything(), expect.anything() ];
				value = createSourceData();
				computeExpectedArray = ( field, indexPositions, newItems ) => indexPositions.reduce(( a, i ) => {
					i === 'x'
						? ( a as Array<unknown> ).push( ...newItems )
						: ( a as Array<unknown> ).push(( value[ field ] as Array<unknown> )[ i ]);
					return a;
				}, []);
			});
			test( 'removes a specified number of elements from a specified value array index and inserts new items at that index', () => {
				const _value = withMatrix();
				setValue( _value, {
					friends: { [ SPLICE_TAG ]: [ 2, 1, ...newItems ] },
					matrix: { [ 2 ]: { [ SPLICE_TAG ]: [ 0, 5, ...newItems ] } },
					tags: { [ SPLICE_TAG ]: [ 3, 2, ...newItems ] }
				} as unknown as WithMatrix );
				expect( _value ).toEqual({
					...value,
					friends: computeExpectedArray( 'friends', [ 0, 1, 'x' ], newItems ),
					matrix: [
						_value.matrix[ 0 ],
						_value.matrix[ 1 ],
						[ ...newItems, 6, 7 ]
					],
					tags: computeExpectedArray( 'tags', [ 0, 1, 2, 'x', 5, 6 ], newItems )
				});
			} );
			test( 'only updates value slices of the array type', () => {
				const _value : Value = createSourceData();
				setValue( _value, {
					company: { [ SPLICE_TAG ]: [ 0, 2 ] }, // non-array `company` value will be ignored
					friends: { [ SPLICE_TAG ]: [ 0, 2 ] }
				} );
				expect( _value ).toEqual({ ...value, friends: [ value.friends[ 2 ] ] });
			} );
			describe( 'non-optional argument type validation', () => {
				test( 'only accepts an array value consisting of at least two integers', () => expect(
					() => {
						const v : Value = createSourceData();
						setValue( v, {
							friends: {
								[ SPLICE_TAG ]: [ 0, 1 ]
							} as unknown as Value["friends"]
						} )
					}
				).not.toThrow( TypeError ) );
				test.each([
					[ null ], [ undefined ], [ '' ], [ 'test' ], [ {} ], [ { test: expect.anything() } ],
					[ true ], [ [] ], [ [ 3 ] ], [ [ true, true ] ], [ [ 4, true ] ], [ [ 1.2, 0.5 ] ],
					[ { 0: 2, 1: 1 } ]
				])( 'throws `TypeError` for arguments fitting this description: %p', args => expect(
					() => setValue( value, {
						friends: {
							[ SPLICE_TAG ]: args
						} as unknown as Value["friends"]
					} as Changes<Value> )
				).toThrow( TypeError ) );
			} );
			describe( 'additional optional ...newItems variadic argumemt(s)', () => {
				test( 'accepts one or more values to insert contiguously starting from the fromIndex position of the value array', () => {
					const _value : Value = createSourceData();
					setValue( _value, {
						friends: { [ SPLICE_TAG ]: [ 2, 1, ...newItems ] },
						tags: { [ SPLICE_TAG ]: [ 3, 2, ...newItems ] }
					} );
					expect( _value ).toEqual({
						...value,
						friends: computeExpectedArray( 'friends', [ 0, 1, 'x' ], newItems ),
						tags: computeExpectedArray( 'tags', [ 0, 1, 2, 'x', 5, 6 ], newItems )
					});
				} );
			} );
			test( 'trims off all leading elements identical to the value array at same index; adjusts fromIndex & deleteCount inserting new items', () => {
				const _value : Value = createSourceData();
				setValue( _value, {
					friends: { [ SPLICE_TAG ]: [ 0, 3, value.friends[ 0 ], ...newItems ] },
					tags: { [ SPLICE_TAG ]: [ 2, 4, value.tags[ 2 ], value.tags[ 3 ], ...newItems, value.tags[ 0 ] ] }
				});
				expect( _value ).toEqual({
					...value,
					friends: computeExpectedArray( 'friends', [ 0, 'x' ], newItems ),
					tags: computeExpectedArray( 'tags', [ 0, 1, 2, 3, 'x', 0, 6 ], newItems )
				});
			} );
			test( 'ignores a combination of argument #2 = 0 and no new items to insert', () => {
				const _value : Value = createSourceData();
				const onChangeMock = jest.fn();
				setValue( _value, { tags: { [ SPLICE_TAG ]: [ 3, 0 ] } }, onChangeMock );
				expect( _value ).toEqual( value );
				expect( onChangeMock ).not.toHaveBeenCalled();
			} );
			test( 'auto-corrects negative argument #2 to 0', () => {
				const _value : Value = createSourceData();
				const onChangeMock = jest.fn();
				setValue( _value, { tags: { [ SPLICE_TAG ]: [ 3, -2 ] } }, onChangeMock );
				expect( _value ).toEqual( value );
				expect( onChangeMock ).not.toHaveBeenCalled();
			} );
			describe( 'counting from end of value array', () => {
				test.each([
					[ -1, 0, '', [ 0, 1, 2 ] ],
					[ -1, 0, ' along with the optional new element to insert', [ 0, 1, 'x', 2 ] ],
					[ 2, -2, '', [ 0, 1, 2 ] ],
					[ 2, -2, ' along with the optional new element to insert', [ 0, 1, 'x', 2 ] ],
					[ -2, 1, '', [ 0, 2 ] ],
					[ -2, 1, ' along with the optional new element to insert', [ 0, 'x', 2 ] ]
				])( 'accepts negative index in args %d and %d%s', ( from, to, desc, expectedIndices ) => {
					const _value : Value = createSourceData();
					const args = [ from, to ];
					if( desc.length ) { args.push( ...newItems ) }
					setValue( _value, { friends: { [ SPLICE_TAG ]: args } } );
					expect( _value ).toEqual({
						...value,
						friends: computeExpectedArray(
							'friends',
							expectedIndices as Array<number|'x'>,
							( desc.length ? newItems : undefined ) as Array<unknown>
						)
					});
				} );
			} );
			test( 'ignores attempts to remove and re-insert identical values', () => {
				const _value : Value = createSourceData();
				const onChangeMock = jest.fn();
				setValue( _value, {
					friends: { [ SPLICE_TAG ]: [ 0, 1, value.friends[ 0 ] ] },
					tags: { [ SPLICE_TAG ]: [ 5, 1, value.tags[ 5 ] ] }
				}, onChangeMock );
				expect( _value ).toEqual( value );
				expect( onChangeMock ).not.toHaveBeenCalled();
			} );
			test( 'creates new entries for non-existent properties', () => {
				const _value : Value = createSourceData();
				const onChangeMock = jest.fn();
				setValue(
					_value,
					{ testing: { [ SPLICE_TAG ]: [ 1, 1 ] } } as Changes<Value>,
					onChangeMock
				);
				expect( _value ).toEqual({ ...value, testing: [] });
				expect( onChangeMock ).toHaveBeenCalled();
			} );
		} );
		describe( 'on currently undefined value', () => {
			let value : SourceData & {testing? : {}};
			function getShallowUpdate( tag : string ) : {};
			function getShallowUpdate( tag : {} ) : {};
			function getShallowUpdate( tag : any ) : {} {
				return { testing: tag };
			}
			function getUpdate( tag : string ) : {};
			function getUpdate( tag : {} ) : {};
			function getUpdate( tag : any ) : {} {
				return { testing: { value: tag } };
			}
			let onChange : ()=>void;
			beforeAll(() => {
				onChange = () => {};
				value = createSourceData();
			});

			afterEach(() => { delete value.testing });

			interface ExpectVal { value: Array<any>|Record<any, any> }

			describe.each`
				tag											| desc										| expected
				${ CLEAR_TAG }								| ${ 'as a string tag' }					| ${ {} } 
				${ [ CLEAR_TAG ] }							| ${ 'in array payload' }					| ${ { value: [ undefined ] } }
				${ { 1: CLEAR_TAG } }						| ${ 'in indexed-object payload' }			| ${ { value: [ undefined, undefined ] } }	
				${ { places: [ CLEAR_TAG, CLEAR_TAG ] } }	| ${ 'in a nested payload' }				| ${ { value: { places: [ undefined, undefined ] } } }
				${ { places: CLEAR_TAG } }					| ${ 'as a string in a nested payload' }	| ${ { value: {} } }
			`( `using '${ CLEAR_TAG }' tag property key $desc`, ( input : Record<string, unknown> ) => {
				let expected = input.expected; 
				let tag = input.tag as string;
				test( 'sets shallowly embedded tag', () => {
					setValue( value, getShallowUpdate( tag ), onChange );
					expect( value.testing ).toEqual( ( expected as ExpectVal ).value );
				} );
				test( 'sets deeply embedded tag', () => {
					setValue( value, getUpdate( tag ), onChange );
					expect( value.testing ).toEqual( expected );
				} );
				describe( 'from within an array slice ancestor context', () => {
					test( 'is supported', () => {
						expected = ( expected as ExpectVal ).value;
						setValue( value, getShallowUpdate([ tag ]) );
						expect( value.testing ).toEqual([ expected ]);
						delete value.testing;
						setValue( value, getShallowUpdate({ 2: tag }) );
						expect( value.testing ).toEqual([ undefined, undefined, expected ]);
						delete value.testing;
						setValue( value, getUpdate([ tag ]) );
						expect( value.testing ).toEqual({ value: [ expected ] });
						delete value.testing;
						setValue( value, getUpdate({ 2: tag }) );
						expect( value.testing ).toEqual({ value: [ undefined, undefined, expected ] });
						delete value.testing;
					} );
				} );
			} );
			describe( `using '${ DELETE_TAG }' tag property key`, () => {
				let tag : { "@@DELETE": string[] };
				beforeAll(() => { tag = { [ DELETE_TAG ]: [ 'area', 'country', 'line' ] } });
				test( 'sets shallowly embedded tag', () => {
					setValue( value, getShallowUpdate( tag ), onChange );
					expect( value.testing ).toEqual( undefined );
				} );
				test( 'sets deeply embedded tag', () => {
					setValue( value, getUpdate( tag ), onChange );
					expect( value.testing ).toEqual({});
				} );
				describe( 'from within an array slice ancestor context', () => {
					test( 'is supported', () => {
						setValue( value, getShallowUpdate([ tag ]) );
						expect( value.testing ).toEqual([ undefined ]);
						delete value.testing;
						setValue( value, getShallowUpdate({ 2: tag }) );
						expect( value.testing ).toEqual([ undefined, undefined, undefined ]);
						delete value.testing;
						setValue( value, getUpdate([ tag ]) );
						expect( value.testing ).toEqual({ value: [ undefined ] });
						delete value.testing;
						setValue( value, getUpdate({ 2: tag }) );
						expect( value.testing ).toEqual({ value: [ undefined, undefined, undefined ] });
						delete value.testing;
					} );
				} );
			} );
			describe( `using '${ MOVE_TAG }' tag property key`, () => {
				let tag : { "@@MOVE": [number, number ] };
				beforeAll(() => { tag = { [ MOVE_TAG ]: [ 0, 2 ] } });
				test( 'sets shallowly embedded tag', () => {
					setValue( value, getShallowUpdate( tag ), onChange );
					expect( value.testing ).toEqual( [] );
				} );
				test( 'sets deeply embedded tag', () => {
					setValue( value, getUpdate( tag ), onChange );
					expect( value.testing ).toEqual({ value: [] });
				} );
				describe( 'from within an array slice ancestor context', () => {
					test( 'is supported', () => {
						setValue( value, getShallowUpdate([ tag ]) );
						expect( value.testing ).toEqual([[]]);
						delete value.testing;
						setValue( value, getShallowUpdate({ 2: tag }) );
						expect( value.testing ).toEqual([ undefined, undefined, [] ]);
						delete value.testing;
						setValue( value, getUpdate([ tag ]) );
						expect( value.testing ).toEqual({ value: [[]] });
						delete value.testing;
						setValue( value, getUpdate({ 2: tag }) );
						expect( value.testing ).toEqual({ value: [ undefined, undefined, [] ] });
						delete value.testing;
					} );
				} );
			} );
			describe( `using '${ PUSH_TAG }' tag property key`, () => {
				let _value : Array<unknown>;
				let tag : { "@@PUSH": typeof _value };
				beforeAll(() => {
					_value = [ { prop: expect.anything() }, expect.anything() ];
					tag = { [ PUSH_TAG ]: _value };
				});
				test( 'sets shallowly embedded tag', () => {
					setValue( value, getShallowUpdate( tag ), onChange );
					expect( value.testing ).toEqual( _value );
				} );
				test( 'sets deeply embedded tag', () => {
					setValue( value, getUpdate( tag ), onChange );
					expect( value.testing ).toEqual({ value: _value });
				} );
				describe( 'from within an array slice ancestor context', () => {
					test( 'is supported', () => {
						setValue( value, getShallowUpdate([ tag ]) );
						expect( value.testing ).toEqual([ _value ]);
						delete value.testing;
						setValue( value, getShallowUpdate({ 2: tag }) );
						expect( value.testing ).toEqual([ undefined, undefined, _value ]);
						delete value.testing;
						setValue( value, getUpdate([ tag ]) );
						expect( value.testing ).toEqual({ value: [ _value ] });
						delete value.testing;
						setValue( value, getUpdate({ 2: tag }) );
						expect( value.testing ).toEqual({ value: [ undefined, undefined, _value ] });
						delete value.testing;
					} );
				} );
			} );
			describe( `using '${ REPLACE_TAG }' tag property key`, () => {
				let _value : unknown;
				let tag : { "@@REPLACE": typeof _value };
				beforeAll(() => {
					_value = 'REPLACEMENT STATE VALUE';
					tag = { [ REPLACE_TAG ]: _value };
				});
				test( 'sets shallowly embedded tag', () => {
					setValue( value, getShallowUpdate( tag ), onChange );
					expect( value.testing ).toEqual( _value );
				} );
				test( 'sets deeply embedded tag', () => {
					setValue( value, getUpdate( tag ), onChange );
					expect( value.testing ).toEqual({ value: _value });
				} );
				describe( 'from within an array slice ancestor context', () => {
					test( 'is supported', () => {
						setValue( value, getShallowUpdate([ tag ]) );
						expect( value.testing ).toEqual([ _value ]);
						delete value.testing;
						setValue( value, getShallowUpdate({ 2: tag }) );
						expect( value.testing ).toEqual([ undefined, undefined, _value ]);
						delete value.testing;
						setValue( value, getUpdate([ tag ]) );
						expect( value.testing ).toEqual({ value: [ _value ] });
						delete value.testing;
						setValue( value, getUpdate({ 2: tag }) );
						expect( value.testing ).toEqual({ value: [ undefined, undefined, _value ] });
						delete value.testing;
					} );
				} );
			} );
			describe( `using '${ SET_TAG }' tag property key`, () => {
				let _value : unknown;
				let tag : { "@@SET": typeof _value };
				beforeAll(() => {
					_value = 'STATE UPDATE VALUE';
					tag = { [ SET_TAG ]: _value }
				});
				test( 'sets shallowly embedded tag', () => {
					setValue( value, getShallowUpdate( tag ), onChange );
					expect( value.testing ).toEqual( _value );
				} );
				test( 'sets deeply embedded tag', () => {
					setValue( value, getUpdate( tag ), onChange );
					expect( value.testing ).toEqual({ value: _value });
				} );
				describe( 'from within an array slice ancestor context', () => {
					test( 'is supported', () => {
						setValue( value, getShallowUpdate([ tag ]) );
						expect( value.testing ).toEqual([ _value ]);
						delete value.testing;
						setValue( value, getShallowUpdate({ 2: tag }) );
						expect( value.testing ).toEqual([ undefined, undefined, _value ]);
						delete value.testing;
						setValue( value, getUpdate([ tag ]) );
						expect( value.testing ).toEqual({ value: [ _value ] });
						delete value.testing;
						setValue( value, getUpdate({ 2: tag }) );
						expect( value.testing ).toEqual({ value: [ undefined, undefined, _value ] });
						delete value.testing;
					} );
				} );
			} );
			describe( `using computed '${ SET_TAG }' tag property key`, () => {
				let expected: unknown;
				let tag : { "@@SET": ( p : typeof expected ) => typeof expected };
				beforeAll(() => {
					expected = 'COMPUTED STATE UPDATE VALUE';
					tag = { [ SET_TAG ]: prev => prev ?? expected };
				});
				test( 'sets shallowly embedded tag', () => {
					setValue( value, getShallowUpdate( tag ), onChange );
					expect( value.testing ).toEqual( expected );
				} );
				test( 'sets deeply embedded tag', () => {
					setValue( value, getUpdate( tag ), onChange );
					expect( value.testing ).toEqual({ value: expected });
				} );
				describe( 'from within an array slice ancestor context', () => {
					test( 'is supported', () => {
						setValue( value, getShallowUpdate([ tag ]) );
						expect( value.testing ).toEqual([ expected ]);
						delete value.testing;
						setValue( value, getShallowUpdate({ 2: tag }) );
						expect( value.testing ).toEqual([ undefined, undefined, expected ]);
						delete value.testing;
						setValue( value, getUpdate([ tag ]) );
						expect( value.testing ).toEqual({ value: [ expected ] });
						delete value.testing;
						setValue( value, getUpdate({ 2: tag }) );
						expect( value.testing ).toEqual({ value: [ undefined, undefined, expected ] });
						delete value.testing;
					} );
				} );
			} );
			describe( `using '${ SPLICE_TAG }' tag property key`, () => {
				let data : unknown;
				let dataTag : { "@@SPLICE": [ number, number, typeof data ] };
				let tag : { "@@SPLICE": [ number, number ] };
				beforeAll(() => {
					data = { color: 'blue' };
					dataTag = { [ SPLICE_TAG ]: [ 1, 1, data ] };
					tag = { [ SPLICE_TAG ]: [ 1, 1 ] };
				});
				describe( 'to remove from undefined value', () => {
					test( 'shallowly creates empty array by default', () => {
						setValue( value, getShallowUpdate( tag ), onChange );
						expect( value.testing ).toEqual( [] );
					} );
					test( 'creates empty array by default', () => {
						setValue( value, getUpdate( tag ), onChange );
						expect( value.testing ).toEqual({ value: [] });
					} );
				} );
				describe( 'to remove from and insert into undefined value', () => {
					test( 'shallowly creates new array value slice and inserts new elements', () => {
						setValue( value, getShallowUpdate( dataTag ), onChange );
						expect( value.testing ).toEqual([ data ]);
					} );
					test( 'creates new array value slice and inserts new elements', () => {
						setValue( value, getUpdate( dataTag ), onChange );
						expect( value.testing ).toEqual({ value: [ data ] });
					} );
				} );
				describe( 'from within an array slice ancestor context', () => {
					test( 'is supported', () => {
						setValue( value, getShallowUpdate([ tag ]) );
						expect( value.testing ).toEqual([[]]);
						delete value.testing;
						setValue( value, getShallowUpdate({ 2: tag }) );
						expect( value.testing ).toEqual([ undefined, undefined, [] ]);
						delete value.testing;
						setValue( value, getUpdate([ tag ]) );
						expect( value.testing ).toEqual({ value: [[]] });
						delete value.testing;
						setValue( value, getUpdate({ 2: tag }) );
						expect( value.testing ).toEqual({ value: [ undefined, undefined, [] ] });
						delete value.testing;
						setValue( value, getShallowUpdate([ dataTag ]) );
						expect( value.testing ).toEqual([[ data ]]);
						delete value.testing;
						setValue( value, getShallowUpdate({ 2: dataTag }) );
						expect( value.testing ).toEqual([ undefined, undefined, [ data ] ]);
						delete value.testing;
						setValue( value, getUpdate([ dataTag ]) );
						expect( value.testing ).toEqual({ value: [[ data ]] });
						delete value.testing;
						setValue( value, getUpdate({ 2: dataTag }) );
						expect( value.testing ).toEqual({ value: [ undefined, undefined, [ data ] ] });
						delete value.testing;
					} );
				} );
			} );
		} );
	} );
	describe( 'utilizing all set tags in a single call', () => {
		test( 'testing', () => {
			const onChangeMock = jest.fn();
			const value = {
				...createSourceData(),
				faveColors: [ 'white', 'grey', 'green', 'blue', 'navy', 'midnight blue', 'indigo', 'sky blue' ],
				pets: [ 'Coco', 'Mimi', 'Kiki', 'Titi', 'Fifi', 'Lili' ]
			};
			const _value = clonedeep( value );
			const NEW_PUSH_TAG_VALUES = [ { prop: 55 }, 22 ];
			const NEW_REPLACE_TAG_VALUE = 'REPLACEMENT STATE VALUE';
			const NEW_SET_TAG_VALUE = 'STATE UPDATE VALUE';
			const NEW_SET_TAG_VALUE_COMPUTED = 'COMPUTED STATE UPDATE VALUE';
			const changes = {
				age: 97,
				faveColors: {
					[ MOVE_TAG ]: [ -5, 2, 4 ], // => ['white', 'grey', 'blue', 'navy', 'midnight blue', 'indigo', 'green', 'sky blue']
					[ SPLICE_TAG ]: [ 0, 2, 'red', 'orange', 'yellow' ], // ['red', 'orange', 'yellow', 'blue', 'navy', 'midnight blue', 'indigo', 'green', 'sky blue']
					[ PUSH_TAG ]: [ 'silver', 'gold', 'bronze' ] // [...,'silver', 'gold', 'bronze']
				},
				CLEAR_TAG_ON_NEW_PROPS_A: CLEAR_TAG,
				CLEAR_TAG_ON_NEW_PROPS_B: { value: CLEAR_TAG },
				CLEAR_TAG_ON_NEW_PROPS_C: { value: { places: CLEAR_TAG } },
				CLEAR_TAG_ON_NEW_PROPS_D: { value: { places: [ CLEAR_TAG, CLEAR_TAG ] } },
				DELETE_TAG_ON_NEW_PROPS_A: { [ DELETE_TAG ]: [ 'area', 'country', 'line' ] },
				DELETE_TAG_ON_NEW_PROPS_B: { value: { [ DELETE_TAG ]: [ 'area', 'country', 'line' ] } },
				DELETE_TAG_ON_NEW_PROPS_C: { value: { places: { [ DELETE_TAG ]: [ 'area', 'country', 'line' ] } } },
				MOVE_TAG_ON_NEW_PROPS_A: { [ MOVE_TAG ]: [ 0, 2 ] },
				MOVE_TAG_ON_NEW_PROPS_B: { value: { [ MOVE_TAG ]: [ 0, 2 ] } },
				MOVE_TAG_ON_NEW_PROPS_C: { value: { places: { [ MOVE_TAG ]: [ 0, 2 ] } } },
				PUSH_TAG_ON_NEW_PROPS_A: { [ PUSH_TAG ]: NEW_PUSH_TAG_VALUES },
				PUSH_TAG_ON_NEW_PROPS_B: { value: { [ PUSH_TAG ]: NEW_PUSH_TAG_VALUES } },
				PUSH_TAG_ON_NEW_PROPS_C: { value: { places: { [ PUSH_TAG ]: NEW_PUSH_TAG_VALUES } } },
				REPLACE_TAG_ON_NEW_PROPS_A: { [ REPLACE_TAG ]: NEW_REPLACE_TAG_VALUE },
				REPLACE_TAG_ON_NEW_PROPS_B: { value: { [ REPLACE_TAG ]: NEW_REPLACE_TAG_VALUE } },
				REPLACE_TAG_ON_NEW_PROPS_C: { value: { places: { [ REPLACE_TAG ]: NEW_REPLACE_TAG_VALUE } } },
				SET_TAG_ON_NEW_PROPS_A: { [ SET_TAG ]: NEW_SET_TAG_VALUE },
				SET_TAG_ON_NEW_PROPS_B: { value: { [ SET_TAG ]: NEW_SET_TAG_VALUE } },
				SET_TAG_ON_NEW_PROPS_C: { value: { places: { [ SET_TAG ]: NEW_SET_TAG_VALUE } } },
				SET_TAG_ON_NEW_PROPS_COMPUTED_A: { [ SET_TAG ]: ( prev : unknown ) => prev ?? NEW_SET_TAG_VALUE_COMPUTED },
				SET_TAG_ON_NEW_PROPS_COMPUTED_B: { value: { [ SET_TAG ]: ( prev : unknown ) => prev ?? NEW_SET_TAG_VALUE_COMPUTED } },
				SET_TAG_ON_NEW_PROPS_COMPUTED_C: { value: { places: { [ SET_TAG ]: ( prev : unknown ) => prev ?? NEW_SET_TAG_VALUE_COMPUTED } } },
				SPLICE_TAG_ON_NEW_PROPS_A: { [ SPLICE_TAG ]: [ 1, 1 ] },
				SPLICE_TAG_ON_NEW_PROPS_B: { value: { [ SPLICE_TAG ]: [ 1, 1 ] } },
				SPLICE_TAG_ON_NEW_PROPS_C: { value: { places: { [ SPLICE_TAG ]: [ 1, 1 ] } } },
				friends: {
					[ DELETE_TAG ]: [ 0, -2 ],
					1: { name: { first: 'Mary' } },
					2: CLEAR_TAG
				},
				history: {
					places: {
						[ DELETE_TAG ]: [ 0, 2 ],
						testing: expect.anything() // this will be ignored: `testing` is neither a tag command key nor a valid array index
					}
				},
				pets: [
					{ [ REPLACE_TAG ]: 'Titi' },
					'Deedee',
					{ [ CLEAR_TAG ]: expect.anything() },
					'Momo',
					{ [ SET_TAG ]: ( s : unknown ) => s },
					'Lala',
					'Lulu',
					'Chuchu'
				],
				tags: {
					'-1': { [ SET_TAG ]: 'new last item' },
					1: { [ REPLACE_TAG ]: 'new 2nd item' },
					4: { [ SET_TAG ]: ( s : string ) => `${ s }_${ s.length }` }
				}
			};
			setValue( _value, changes as unknown as Changes<Value>, onChangeMock );
			expect( _value ).toEqual({
				...value,
				age: 97,
				faveColors: ['red', 'orange', 'yellow', 'blue', 'navy', 'midnight blue', 'indigo', 'green', 'sky blue', 'silver', 'gold', 'bronze' ],
				friends: [ value.friends[ 2 ], { name: { first: 'Mary' } }, undefined ],
				history: { places: [ value.history.places[ 1 ] ] },
				pets: [ 'Titi', 'Deedee', '', 'Momo', value.pets[ 4 ], 'Lala', 'Lulu', 'Chuchu' ],
				tags: [ 'minim', 'new 2nd item', 'dolor', 'in', 'ullamco_7', 'laborum', 'new last item' ],
				CLEAR_TAG_ON_NEW_PROPS_B: {},
				CLEAR_TAG_ON_NEW_PROPS_C: { value: {} },
				CLEAR_TAG_ON_NEW_PROPS_D: { value: { places: [ undefined, undefined ] } },
				DELETE_TAG_ON_NEW_PROPS_B: {},
				DELETE_TAG_ON_NEW_PROPS_C: { value: {} },
				MOVE_TAG_ON_NEW_PROPS_A: [],
				MOVE_TAG_ON_NEW_PROPS_B: { value: [] },
				MOVE_TAG_ON_NEW_PROPS_C: { value: { places: [] } },
				PUSH_TAG_ON_NEW_PROPS_A: [ { prop: 55 }, 22 ],
				PUSH_TAG_ON_NEW_PROPS_B: { value: [ { prop: 55 }, 22 ] },
				PUSH_TAG_ON_NEW_PROPS_C: { value: { places: [ { prop: 55 }, 22 ] } },
				REPLACE_TAG_ON_NEW_PROPS_A: 'REPLACEMENT STATE VALUE',
				REPLACE_TAG_ON_NEW_PROPS_B: { value: 'REPLACEMENT STATE VALUE' },
				REPLACE_TAG_ON_NEW_PROPS_C: { value: { places: 'REPLACEMENT STATE VALUE' } },
				SET_TAG_ON_NEW_PROPS_A: 'STATE UPDATE VALUE',
				SET_TAG_ON_NEW_PROPS_B: { value: 'STATE UPDATE VALUE' },
				SET_TAG_ON_NEW_PROPS_C: { value: { places: 'STATE UPDATE VALUE' } },
				SET_TAG_ON_NEW_PROPS_COMPUTED_A: 'COMPUTED STATE UPDATE VALUE',
				SET_TAG_ON_NEW_PROPS_COMPUTED_B: { value: 'COMPUTED STATE UPDATE VALUE' },
				SET_TAG_ON_NEW_PROPS_COMPUTED_C: { value: { places: 'COMPUTED STATE UPDATE VALUE' } },
				SPLICE_TAG_ON_NEW_PROPS_A: [],
				SPLICE_TAG_ON_NEW_PROPS_B: { value: [] },
				SPLICE_TAG_ON_NEW_PROPS_C: { value: { places: [] } }
			});
			expect( onChangeMock ).toBeCalledTimes( 1 );
        	expect( onChangeMock ).toBeCalledWith({
				age: 97,
				faveColors: [
					'red',      'orange',
					'yellow',   'blue',
					'navy',     'midnight blue',
					'indigo',   'green',
					'sky blue', 'silver',
					'gold',     'bronze'
				],
				CLEAR_TAG_ON_NEW_PROPS_B: { value: undefined },
				CLEAR_TAG_ON_NEW_PROPS_C: { value: { places: undefined } },
				CLEAR_TAG_ON_NEW_PROPS_D: { value: { places: [ undefined, undefined ] } },
				DELETE_TAG_ON_NEW_PROPS_B: { value: undefined },
				DELETE_TAG_ON_NEW_PROPS_C: { value: { places: undefined } },
				MOVE_TAG_ON_NEW_PROPS_B: { value: [] },
				MOVE_TAG_ON_NEW_PROPS_C: { value: { places: [] } },
				PUSH_TAG_ON_NEW_PROPS_A: [ { prop: 55 }, 22 ],
				PUSH_TAG_ON_NEW_PROPS_B: { value: [ { prop: 55 }, 22 ] },
				PUSH_TAG_ON_NEW_PROPS_C: { value: { places: [ { prop: 55 }, 22 ] } },
				REPLACE_TAG_ON_NEW_PROPS_A: 'REPLACEMENT STATE VALUE',
				REPLACE_TAG_ON_NEW_PROPS_B: { value: 'REPLACEMENT STATE VALUE' },
				REPLACE_TAG_ON_NEW_PROPS_C: { value: { places: 'REPLACEMENT STATE VALUE' } },
				SET_TAG_ON_NEW_PROPS_A: 'STATE UPDATE VALUE',
				SET_TAG_ON_NEW_PROPS_B: { value: 'STATE UPDATE VALUE' },
				SET_TAG_ON_NEW_PROPS_C: { value: { places: 'STATE UPDATE VALUE' } },
				SET_TAG_ON_NEW_PROPS_COMPUTED_A: 'COMPUTED STATE UPDATE VALUE',
				SET_TAG_ON_NEW_PROPS_COMPUTED_B: { value: 'COMPUTED STATE UPDATE VALUE' },
				SET_TAG_ON_NEW_PROPS_COMPUTED_C: { value: { places: 'COMPUTED STATE UPDATE VALUE' } },
				SPLICE_TAG_ON_NEW_PROPS_A: [],
				SPLICE_TAG_ON_NEW_PROPS_B: { value: [] },
				SPLICE_TAG_ON_NEW_PROPS_C: { value: { places: [] } },
				friends: [
           			{ id: 2, name: { first: 'Carey', last: 'Osborne' } },
					{ name: { first: 'Mary' } },
					undefined
				],
				history: {
					places: [{
        				city: 'Atlanta',
        				country: 'US',
        				state: 'GA',
        				year: '2008'
					}]
				},
				pets: [
					'Titi', 'Deedee',
					'',     'Momo',
					'Fifi', 'Lala',
					'Lulu', 'Chuchu'
				],
				tags: [
					undefined,
					'new 2nd item',
					undefined,
					undefined,
					'ullamco_7',
					undefined,
					'new last item'
				]
        	}, [
		  		[ 'CLEAR_TAG_ON_NEW_PROPS_B' ],
          		[ 'CLEAR_TAG_ON_NEW_PROPS_C' ],
          		[ 'CLEAR_TAG_ON_NEW_PROPS_D' ],
          		[ 'DELETE_TAG_ON_NEW_PROPS_B' ],
          		[ 'DELETE_TAG_ON_NEW_PROPS_C' ],
          		[ 'MOVE_TAG_ON_NEW_PROPS_B' ],
          		[ 'MOVE_TAG_ON_NEW_PROPS_C' ],
          		[ 'PUSH_TAG_ON_NEW_PROPS_A' ],
          		[ 'PUSH_TAG_ON_NEW_PROPS_B' ],
          		[ 'PUSH_TAG_ON_NEW_PROPS_C' ],
          		[ 'REPLACE_TAG_ON_NEW_PROPS_A' ],
          		[ 'REPLACE_TAG_ON_NEW_PROPS_B' ],
          		[ 'REPLACE_TAG_ON_NEW_PROPS_C' ],
          		[ 'SET_TAG_ON_NEW_PROPS_A' ],
          		[ 'SET_TAG_ON_NEW_PROPS_B' ],
          		[ 'SET_TAG_ON_NEW_PROPS_C' ],
          		[ 'SET_TAG_ON_NEW_PROPS_COMPUTED_A' ],
          		[ 'SET_TAG_ON_NEW_PROPS_COMPUTED_B' ],
          		[ 'SET_TAG_ON_NEW_PROPS_COMPUTED_C' ],
          		[ 'SPLICE_TAG_ON_NEW_PROPS_A' ],
          		[ 'SPLICE_TAG_ON_NEW_PROPS_B' ],
          		[ 'SPLICE_TAG_ON_NEW_PROPS_C' ],
          		[ 'age' ],
          		[ 'faveColors' ],
          		[ 'friends' ],
          		[ 'history', 'places' ],
          		[ 'pets' ],
          		[ 'tags', -6 ],
          		[ 'tags', -3 ],
          		[ 'tags', -1 ],
          		[ 'tags', 1 ],
          		[ 'tags', 4 ],
          		[ 'tags', 6 ]
        	], [
          		[ 'age' ],
          		[ 'faveColors' ],
          		[ 'CLEAR_TAG_ON_NEW_PROPS_B' ],
          		[ 'CLEAR_TAG_ON_NEW_PROPS_C' ],
          		[ 'CLEAR_TAG_ON_NEW_PROPS_D' ],
          		[ 'DELETE_TAG_ON_NEW_PROPS_B' ],
          		[ 'DELETE_TAG_ON_NEW_PROPS_C' ],
          		[ 'MOVE_TAG_ON_NEW_PROPS_B' ],
          		[ 'MOVE_TAG_ON_NEW_PROPS_C' ],
          		[ 'PUSH_TAG_ON_NEW_PROPS_A' ],
          		[ 'PUSH_TAG_ON_NEW_PROPS_B' ],
          		[ 'PUSH_TAG_ON_NEW_PROPS_C' ],
          		[ 'REPLACE_TAG_ON_NEW_PROPS_A' ],
          		[ 'REPLACE_TAG_ON_NEW_PROPS_B' ],
          		[ 'REPLACE_TAG_ON_NEW_PROPS_C' ],
          		[ 'SET_TAG_ON_NEW_PROPS_A' ],
          		[ 'SET_TAG_ON_NEW_PROPS_B' ],
          		[ 'SET_TAG_ON_NEW_PROPS_C' ],
          		[ 'SET_TAG_ON_NEW_PROPS_COMPUTED_A' ],
          		[ 'SET_TAG_ON_NEW_PROPS_COMPUTED_B' ],
          		[ 'SET_TAG_ON_NEW_PROPS_COMPUTED_C' ],
          		[ 'SPLICE_TAG_ON_NEW_PROPS_A' ],
          		[ 'SPLICE_TAG_ON_NEW_PROPS_B' ],
          		[ 'SPLICE_TAG_ON_NEW_PROPS_C' ],
          		[ 'friends' ],
          		[ 'history', 'places' ],
          		[ 'pets' ],
          		[ 'tags', 1 ],
          		[ 'tags', 4 ],
          		[ 'tags', 6 ]
      		]);
		} );
		test( `allows '${ REPLACE_TAG } as an alias for '${ SET_TAG }' without the compute function`, () => {
			const value1 : Value = createSourceData();
			const value2 : Value = createSourceData();
			setValue( value1, { name: { [ REPLACE_TAG ]: { first: 'Jame', last: 'Doe' }, age: 24 } } );
			setValue( value2, { name: { [ SET_TAG ]: { first: 'Jame', last: 'Doe' }, age: 24 } } );
			expect( value1 ).toStrictEqual( value2 );
			expect( value ).not.toEqual( value1 );
		} );
		test( `does not allow '${ REPLACE_TAG } as an alias for '${ SET_TAG }' with the compute function`, () => {
			const value : Value = createSourceData();
			const value1 : Value = createSourceData();
			const value2 : Value = createSourceData();
			const newBalance = 'TEST_BALANCE';
			const computeNewBalance = ( s : unknown ) => newBalance;
			setValue( value1, { balance: { [ REPLACE_TAG ]: computeNewBalance } } );
			setValue( value2, { balance: { [ SET_TAG ]: computeNewBalance } } );
			expect( value1 ).toEqual({ ...value, balance: computeNewBalance });
			expect( value2 ).toEqual({ ...value, balance: newBalance });
		} );
	} );
} );

function assertArray( v : unknown ) { expect( Array.isArray( v ) ).toBe( true ) }
				
