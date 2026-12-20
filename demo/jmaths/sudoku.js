// A sudoku solver as a control vector: depth-first search with backtracking, run by JControl. The grid is
// memory 0..80 (0 = empty), the search state is memory 90..97, the backtrack trail is stack 1. There is no
// compare-and-branch: every test is a gate (acc/acc)' multiplied into a target, as JControl does branching.
// Copyright Cyborg Unicorn Pty Ltd
//
// Use: node tools/sudoku/sudoku.js <81 digits, 0 or . for empty> [budget]
// or from code: sudokuSolve(arrGrid81, intBudget) -> { arrGrid: [81], strState, intSteps }

var g_intSudokuCursor = 90;		// the cell being filled
var g_intSudokuCandidate = 91;	// the digit being tried there
var g_intSudokuIndex = 92;		// loop counter over the 9 cells of a row, column or box
var g_intSudokuAddress = 93;	// the grid address being checked (read through indirect)
var g_intSudokuRowBase = 94;	// first address of the cursor's row
var g_intSudokuColumn = 95;		// the cursor's column
var g_intSudokuBoxBase = 96;	// first address of the cursor's box
var g_intSudokuScratch = 97;

var jcontrolAssemble;
var JControl;

if (typeof jcontrolAssemble === 'undefined' && typeof require !== 'undefined')
{
	jcontrolAssemble = require('../../jcontrol.js').jcontrolAssemble;
	JControl = require('../../jcontrol.js').JControl;
}

// branch to the label when the accumulator is zero: the gate inverted by subtracting 1 (#' - 1 = -1, 1 - 1 = 0)
function sudokuBranchZero(strLabel_a)
{
	return [['gate', 'accumulator'], ['subtract', 'immediate', 1], ['gate', 'accumulator'], ['multiply', 'immediate', strLabel_a], ['goto', 'accumulator']];
}

// the control vector, with labels
function sudokuProgram()
{
	var arrRows = [];

	function emit(arrEntries_a)
	{
		var intI = 0;

		for (intI = 0; intI < arrEntries_a.length; intI = intI + 1)
		{
			arrRows.push(arrEntries_a[intI]);
		}
	}

	emit([
		['load', 'immediate', 0],
		['store', 'immediate', g_intSudokuCursor],

		// find the next empty cell from the cursor; past 80 the grid is full
		'find',
		['load', 'direct', g_intSudokuCursor],
		['subtract', 'immediate', 81]
	]);
	emit(sudokuBranchZero('solved'));
	emit([
		['load', 'indirect', g_intSudokuCursor]
	]);
	emit(sudokuBranchZero('empty'));
	emit([
		['load', 'direct', g_intSudokuCursor],
		['add', 'immediate', 1],
		['store', 'immediate', g_intSudokuCursor],
		['goto', 'immediate', 'find'],

		'empty',
		['load', 'immediate', 1],
		['store', 'immediate', g_intSudokuCandidate],

		// try the candidate at the cursor; a candidate of 10 means every digit failed here
		'try',
		['load', 'direct', g_intSudokuCandidate],
		['subtract', 'immediate', 10]
	]);
	emit(sudokuBranchZero('backtrack'));
	emit([
		// row: base = (cursor / 9) * 9
		['load', 'direct', g_intSudokuCursor],
		['divide', 'immediate', 9],
		['multiply', 'immediate', 9],
		['store', 'immediate', g_intSudokuRowBase],
		['load', 'immediate', 0],
		['store', 'immediate', g_intSudokuIndex],

		'rowLoop',
		['load', 'direct', g_intSudokuIndex],
		['subtract', 'immediate', 9]
	]);
	emit(sudokuBranchZero('columnCheck'));
	emit([
		['load', 'direct', g_intSudokuRowBase],
		['add', 'direct', g_intSudokuIndex],
		['store', 'immediate', g_intSudokuAddress],
		['load', 'indirect', g_intSudokuAddress],
		['subtract', 'direct', g_intSudokuCandidate]
	]);
	emit(sudokuBranchZero('nextCandidate'));
	emit([
		['load', 'direct', g_intSudokuIndex],
		['add', 'immediate', 1],
		['store', 'immediate', g_intSudokuIndex],
		['goto', 'immediate', 'rowLoop'],

		// column: cursor mod 9, cells column + 9 * i
		'columnCheck',
		['load', 'direct', g_intSudokuCursor],
		['remainder', 'immediate', 9],
		['store', 'immediate', g_intSudokuColumn],
		['load', 'immediate', 0],
		['store', 'immediate', g_intSudokuIndex],

		'columnLoop',
		['load', 'direct', g_intSudokuIndex],
		['subtract', 'immediate', 9]
	]);
	emit(sudokuBranchZero('boxCheck'));
	emit([
		['load', 'direct', g_intSudokuIndex],
		['multiply', 'immediate', 9],
		['add', 'direct', g_intSudokuColumn],
		['store', 'immediate', g_intSudokuAddress],
		['load', 'indirect', g_intSudokuAddress],
		['subtract', 'direct', g_intSudokuCandidate]
	]);
	emit(sudokuBranchZero('nextCandidate'));
	emit([
		['load', 'direct', g_intSudokuIndex],
		['add', 'immediate', 1],
		['store', 'immediate', g_intSudokuIndex],
		['goto', 'immediate', 'columnLoop'],

		// box: base = (cursor / 27) * 27 + (column / 3) * 3, cells base + (i / 3) * 9 + i mod 3
		'boxCheck',
		['load', 'direct', g_intSudokuCursor],
		['divide', 'immediate', 27],
		['multiply', 'immediate', 27],
		['store', 'immediate', g_intSudokuBoxBase],
		['load', 'direct', g_intSudokuColumn],
		['divide', 'immediate', 3],
		['multiply', 'immediate', 3],
		['add', 'direct', g_intSudokuBoxBase],
		['store', 'immediate', g_intSudokuBoxBase],
		['load', 'immediate', 0],
		['store', 'immediate', g_intSudokuIndex],

		'boxLoop',
		['load', 'direct', g_intSudokuIndex],
		['subtract', 'immediate', 9]
	]);
	emit(sudokuBranchZero('place'));
	emit([
		['load', 'direct', g_intSudokuIndex],
		['divide', 'immediate', 3],
		['multiply', 'immediate', 9],
		['store', 'immediate', g_intSudokuScratch],
		['load', 'direct', g_intSudokuIndex],
		['remainder', 'immediate', 3],
		['add', 'direct', g_intSudokuScratch],
		['add', 'direct', g_intSudokuBoxBase],
		['store', 'immediate', g_intSudokuAddress],
		['load', 'indirect', g_intSudokuAddress],
		['subtract', 'direct', g_intSudokuCandidate]
	]);
	emit(sudokuBranchZero('nextCandidate'));
	emit([
		['load', 'direct', g_intSudokuIndex],
		['add', 'immediate', 1],
		['store', 'immediate', g_intSudokuIndex],
		['goto', 'immediate', 'boxLoop'],

		// place the candidate, remember the cell on stack 1, move on
		'place',
		['load', 'direct', g_intSudokuCandidate],
		['store', 'direct', g_intSudokuCursor],
		['load', 'direct', g_intSudokuCursor],
		['push', 'immediate', 1],
		['add', 'immediate', 1],
		['store', 'immediate', g_intSudokuCursor],
		['goto', 'immediate', 'find'],

		'nextCandidate',
		['load', 'direct', g_intSudokuCandidate],
		['add', 'immediate', 1],
		['store', 'immediate', g_intSudokuCandidate],
		['goto', 'immediate', 'try'],

		// back to the last placed cell: its digit + 1 is the next candidate there. An empty stack (the pop
		// steps aside under the ghost absence policy) leaves the -1 in place: no solution.
		'backtrack',
		['load', 'immediate', -1],
		['pop', 'immediate', 1],
		['store', 'immediate', g_intSudokuScratch],
		['add', 'immediate', 1]
	]);
	emit(sudokuBranchZero('noSolution'));
	emit([
		['load', 'direct', g_intSudokuScratch],
		['store', 'immediate', g_intSudokuCursor],
		['load', 'indirect', g_intSudokuCursor],
		['add', 'immediate', 1],
		['store', 'immediate', g_intSudokuCandidate],
		['load', 'immediate', 0],
		['store', 'direct', g_intSudokuCursor],
		['goto', 'immediate', 'try'],

		'solved',
		['halt', 'immediate'],

		'noSolution',
		['load', 'immediate', -1],
		['store', 'immediate', g_intSudokuCursor],
		['halt', 'immediate']
	]);

	return arrRows;
}

// solves a grid of 81 numbers (0 empty) within the step budget
function sudokuSolve(arrGrid_a, intBudget_a)
{
	var objMachine = new JControl();
	var objState = null;
	var arrResult = [];
	var intI = 0;

	if (arrGrid_a.length !== 81)
	{
		throw new Error('sudoku: the grid needs 81 cells');
	}

	objMachine.absence('ghost');
	objMachine.program(jcontrolAssemble(sudokuProgram()));

	for (intI = 0; intI < 81; intI = intI + 1)
	{
		objMachine.memory().set([intI], arrGrid_a[intI]);
	}

	objState = objMachine.run(intBudget_a);

	for (intI = 0; intI < 81; intI = intI + 1)
	{
		arrResult.push(objMachine.memory().cell([intI]).toNumber());
	}

	return { arrGrid: arrResult, strState: objState.strState, intSteps: objState.intSteps, blnSolved: objState.strState === 'halted' && objMachine.memory().cell([g_intSudokuCursor]).toNumber() === 81 };
}

// a grid from a string of 81 digits (0 or . empty)
function sudokuFromString(strGrid_a)
{
	var arrResult = [];
	var intI = 0;
	var strChar = '';

	for (intI = 0; intI < strGrid_a.length; intI = intI + 1)
	{
		strChar = strGrid_a.charAt(intI);

		if (strChar >= '0' && strChar <= '9')
		{
			arrResult.push(parseInt(strChar, 10));
		}
		else if (strChar === '.')
		{
			arrResult.push(0);
		}
		else
		{
			throw new Error('sudoku: not a grid character: ' + strChar);
		}
	}

	return arrResult;
}

// the command line: the grid string, then an optional step budget
function sudokuMain()
{
	var objResult = sudokuSolve(sudokuFromString(process.argv[2]), (process.argv.length > 3) ? parseInt(process.argv[3], 10) : 20000000);

	console.log(sudokuToString(objResult.arrGrid) + (objResult.blnSolved ? 'solved' : 'not solved: ' + objResult.strState) + ' in ' + objResult.intSteps + ' steps');
}

function sudokuToString(arrGrid_a)
{
	var strResult = '';
	var intI = 0;

	for (intI = 0; intI < 81; intI = intI + 1)
	{
		strResult = strResult + String(arrGrid_a[intI]) + (((intI + 1) % 9 === 0) ? '\n' : ' ');
	}

	return strResult;
}

if (typeof module !== 'undefined')
{
	module.exports = { sudokuProgram: sudokuProgram, sudokuSolve: sudokuSolve, sudokuFromString: sudokuFromString, sudokuToString: sudokuToString };

	if (require.main === module)
	{
		sudokuMain();
	}
}
