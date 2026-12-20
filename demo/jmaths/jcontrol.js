// JControl: a control vector and the machine that walks it. A control vector is a program held as data: an
// N x 3 JMatrix of (operation, addressing mode, operand) triples. The walker keeps a program counter, an
// accumulator, a memory map and any number of ordinal-numbered stacks, and runs within a step budget.
// Operations are entries of g_objJControlOperations, fn(objMachine_a, objOperand_a, intEntry_a) with the
// operand already resolved through its mode, so a new one is an assignment; the names map to opcodes through
// g_arrJControlOpcodes, which keeps the program a matrix of integers (storable, maskable, computable).
// Copyright Cyborg Unicorn Pty Ltd
//
// Needs jnumber.js and jmatrix.js.
//
// Addressing modes (g_objJControlModes): immediate (the operand is the value), direct (the operand is a memory
// address), indirect (the operand is the address of a cell holding the address), accumulator (the value is the
// accumulator; the operand is ignored).
//
// Control flow is arithmetic where the division paper makes it so: goto with a # target halts the machine, a
// #' target falls through, so a branch is a target multiplied by a gate (c/c)' and no compare-and-branch exists.
// Popping an empty stack reads by the machine's absence policy: poison halts, ghost skips the instruction, zero
// reads zero.

var g_objJControlOperations = {};
var g_arrJControlOpcodes = [];
var g_objJControlModes = { immediate: 0, direct: 1, indirect: 2, accumulator: 3 };

var jnumber;
var jmatrix;
var JMatrix;
var JProof;
var upTack;

if (typeof jnumber === 'undefined' && typeof require !== 'undefined')
{
	jnumber = require('./jnumber.js').jnumber;
	JProof = require('./jnumber.js').JProof;
	upTack = require('./jnumber.js').upTack;
	jmatrix = require('./jmatrix.js').jmatrix;
	JMatrix = require('./jmatrix.js').JMatrix;
}

function doNothingControl()
{
}

g_objJControlOperations.abs = function(objMachine_a, objOperand_a, intEntry_a)
{
	objMachine_a.setAccumulator(jnumber(objMachine_a.accumulator()).abs());
};

g_objJControlOperations.add = function(objMachine_a, objOperand_a, intEntry_a)
{
	objMachine_a.setAccumulator(jnumber(objMachine_a.accumulator()).mode(objMachine_a.modes()).add(objOperand_a).result());
};

// subroutine: pushes the return address and jumps to the operand
g_objJControlOperations.call = function(objMachine_a, objOperand_a, intEntry_a)
{
	objMachine_a.returnPush(intEntry_a + 1);
	objMachine_a.jump(objOperand_a.toNumber());
};

g_objJControlOperations.divide = function(objMachine_a, objOperand_a, intEntry_a)
{
	objMachine_a.setAccumulator(jnumber(objMachine_a.accumulator()).mode(objMachine_a.modes()).divide(objOperand_a).result());
};

// the accumulator becomes its own gate (acc/acc)': 1 when non-zero, #' when zero. The test of the machine.
g_objJControlOperations.gate = function(objMachine_a, objOperand_a, intEntry_a)
{
	var objGate = upTack(objMachine_a.accumulator()).mode(objMachine_a.modes());

	objMachine_a.setAccumulator(jnumber(objGate).mode(objMachine_a.modes()).divide(objGate).result());
};

// jumps to the operand; the walker has already turned a #' operand into a fall-through and a # into a halt
g_objJControlOperations.goto = function(objMachine_a, objOperand_a, intEntry_a)
{
	objMachine_a.jump(objOperand_a.toNumber());
};

g_objJControlOperations.halt = function(objMachine_a, objOperand_a, intEntry_a)
{
	objMachine_a.halt('halted');
};

g_objJControlOperations.load = function(objMachine_a, objOperand_a, intEntry_a)
{
	objMachine_a.setAccumulator(objOperand_a);
};

g_objJControlOperations.multiply = function(objMachine_a, objOperand_a, intEntry_a)
{
	objMachine_a.setAccumulator(jnumber(objMachine_a.accumulator()).mode(objMachine_a.modes()).multiply(objOperand_a).result());
};

g_objJControlOperations.negate = function(objMachine_a, objOperand_a, intEntry_a)
{
	objMachine_a.setAccumulator(jnumber(objMachine_a.accumulator()).negate());
};

// pops stack n (the operand) into the accumulator
g_objJControlOperations.pop = function(objMachine_a, objOperand_a, intEntry_a)
{
	var objValue = objMachine_a.pop(objOperand_a.toNumber());

	if (objValue.isUndefined() && objValue.toString() === "#'")
	{
		doNothingControl();
	}
	else
	{
		objMachine_a.setAccumulator(objValue);
	}
};

// pushes the accumulator on stack n (the operand)
g_objJControlOperations.push = function(objMachine_a, objOperand_a, intEntry_a)
{
	objMachine_a.push(objOperand_a.toNumber(), objMachine_a.accumulator());
};

g_objJControlOperations.remainder = function(objMachine_a, objOperand_a, intEntry_a)
{
	objMachine_a.setAccumulator(jnumber(objMachine_a.accumulator()).mode(objMachine_a.modes()).remainder(objOperand_a).result());
};

g_objJControlOperations['return'] = function(objMachine_a, objOperand_a, intEntry_a)
{
	objMachine_a.jump(objMachine_a.returnPop());
};

// shifts the accumulator's trits by the operand: times 3^k or divided by 3^k
g_objJControlOperations.shiftTrits = function(objMachine_a, objOperand_a, intEntry_a)
{
	objMachine_a.setAccumulator(jnumber(objMachine_a.accumulator()).shiftTrits(objOperand_a.toNumber()));
};

g_objJControlOperations.sqrt = function(objMachine_a, objOperand_a, intEntry_a)
{
	objMachine_a.setAccumulator(jnumber(objMachine_a.accumulator()).sqrt());
};

// stores the accumulator at the memory address the operand gives (immediate: the address itself; direct: the
// address held at that address)
g_objJControlOperations.store = function(objMachine_a, objOperand_a, intEntry_a)
{
	objMachine_a.memory().set([objOperand_a.toNumber()], objMachine_a.accumulator());
};

// runs the registered control vector of that ordinal in this machine, then continues
g_objJControlOperations.substitute = function(objMachine_a, objOperand_a, intEntry_a)
{
	objMachine_a.runProgram(objOperand_a.toNumber());
};

g_objJControlOperations.subtract = function(objMachine_a, objOperand_a, intEntry_a)
{
	objMachine_a.setAccumulator(jnumber(objMachine_a.accumulator()).mode(objMachine_a.modes()).subtract(objOperand_a).result());
};

g_objJControlOperations.tritAnd = function(objMachine_a, objOperand_a, intEntry_a)
{
	objMachine_a.setAccumulator(jnumber(objMachine_a.accumulator()).tritAnd(objOperand_a));
};

g_objJControlOperations.tritNot = function(objMachine_a, objOperand_a, intEntry_a)
{
	objMachine_a.setAccumulator(jnumber(objMachine_a.accumulator()).tritNot());
};

g_objJControlOperations.tritOr = function(objMachine_a, objOperand_a, intEntry_a)
{
	objMachine_a.setAccumulator(jnumber(objMachine_a.accumulator()).tritOr(objOperand_a));
};

g_objJControlOperations.tritXor = function(objMachine_a, objOperand_a, intEntry_a)
{
	objMachine_a.setAccumulator(jnumber(objMachine_a.accumulator()).tritXor(objOperand_a));
};

/** @constructor */
function JControl()
{
	var m_objThis = this;

	var m_objProgram = null;		// the control vector, N x 3
	var m_arrPrograms = [];			// other control vectors, by ordinal, for substitute
	var m_objMemory = null;			// a JMatrix map, address -> cell
	var m_objStacks = {};			// ordinal -> array of JNumbers
	var m_objAccumulator = null;
	var m_arrReturns = [];			// return addresses for call
	var m_intCounter = 0;
	var m_intSteps = 0;
	var m_intBudget = 0;
	var m_strAbsence = 'poison';
	var m_strState = 'ready';		// ready, running, ended, halted, poisoned, aborted, budget
	var m_objStoppedAt = null;		// where a run aborted: { intEntry, strName, objNode }, or null
	var m_objMode = { divideByZero: true, infinitesimal: false, negativePrimes: false, onPoison: 'carry', onGhost: 'carry' };

	// private

	function doNothing()
	{
	}

	// a JNumber in the machine's mode
	function number(varValue_a)
	{
		return jnumber(varValue_a).mode(m_objMode);
	}

	// the operand of an entry resolved through its addressing mode
	function resolve(intMode_a, objOperand_a)
	{
		var objResult = null;

		if (intMode_a === g_objJControlModes.immediate)
		{
			objResult = number(objOperand_a);
		}
		else if (intMode_a === g_objJControlModes.direct)
		{
			objResult = number(m_objMemory.cell([objOperand_a.toNumber()]));
		}
		else if (intMode_a === g_objJControlModes.indirect)
		{
			objResult = number(m_objMemory.cell([m_objMemory.cell([objOperand_a.toNumber()]).toNumber()]));
		}
		else if (intMode_a === g_objJControlModes.accumulator)
		{
			objResult = number(m_objAccumulator);
		}
		else
		{
			throw new Error('JControl: unknown addressing mode ' + intMode_a);
		}

		return objResult;
	}

	// public

	// the absence policy for empty stacks and unset memory: poison, ghost or zero
	this.absence = function(strPolicy_a)
	{
		if (strPolicy_a !== 'poison' && strPolicy_a !== 'ghost' && strPolicy_a !== 'zero')
		{
			throw new Error('JControl: absence must be poison, ghost or zero');
		}

		m_strAbsence = strPolicy_a;
		m_objMemory.absence(strPolicy_a);

		return m_objThis;
	};

	this.accumulator = function()
	{
		return m_objAccumulator;
	};

	// the machine state: counter, steps, state, accumulator, the stacks' depths
	this.describe = function()
	{
		var objResult = { strState: m_strState, intCounter: m_intCounter, intSteps: m_intSteps, intBudget: m_intBudget, strAccumulator: m_objAccumulator.toString(), objStackDepths: {}, objStoppedAt: m_objStoppedAt };
		var strKey = '';

		for (strKey in m_objStacks)
		{
			if (m_objStacks.hasOwnProperty(strKey))
			{
				objResult.objStackDepths[strKey] = m_objStacks[strKey].length;
			}
			else
			{
				doNothing();
			}
		}

		return objResult;
	};

	// stops the machine at the end of the current step
	this.halt = function(strReason_a)
	{
		m_strState = strReason_a;

		return m_objThis;
	};

	// sets the program counter to an entry (checked when the step runs)
	this.jump = function(intTarget_a)
	{
		m_intCounter = intTarget_a;

		return m_objThis;
	};

	// the memory map
	this.memory = function()
	{
		return m_objMemory;
	};

	// the modes the accumulator and cells carry
	// sets extensions and policies for the machine's arithmetic: { divideByZero, infinitesimal, negativePrimes,
	// onPoison, onGhost }. onPoison 'abort' makes the first poison end the run with stoppedAt set.
	this.mode = function(objMode_a)
	{
		var strKey = '';

		for (strKey in objMode_a)
		{
			if (objMode_a.hasOwnProperty(strKey))
			{
				if (strKey === 'onPoison' || strKey === 'onGhost')
				{
					if (objMode_a[strKey] !== 'carry' && objMode_a[strKey] !== 'stop' && objMode_a[strKey] !== 'abort')
					{
						throw new Error('JControl: ' + strKey + ' must be carry, stop or abort');
					}
				}
				else if (!m_objMode.hasOwnProperty(strKey) || typeof objMode_a[strKey] !== 'boolean')
				{
					throw new Error('JControl: unknown mode ' + strKey);
				}
				else
				{
					doNothing();
				}

				m_objMode[strKey] = objMode_a[strKey];
			}
			else
			{
				doNothing();
			}
		}

		m_objMemory.mode(m_objMode);
		m_objAccumulator.mode(m_objMode);

		return m_objThis;
	};

	this.modes = function()
	{
		return { divideByZero: m_objMode.divideByZero, infinitesimal: m_objMode.infinitesimal, negativePrimes: m_objMode.negativePrimes, onPoison: m_objMode.onPoison, onGhost: m_objMode.onGhost };
	};

	// pops stack n into a JNumber; an empty stack reads by the absence policy, and under poison also halts
	this.pop = function(intOrdinal_a)
	{
		var objResult = null;

		if (m_objStacks.hasOwnProperty(intOrdinal_a) && m_objStacks[intOrdinal_a].length > 0)
		{
			objResult = m_objStacks[intOrdinal_a].pop();
		}
		else if (m_strAbsence === 'zero')
		{
			objResult = number(0);
		}
		else if (m_strAbsence === 'ghost')
		{
			objResult = number("#'");
		}
		else
		{
			objResult = number('#');
			m_strState = 'poisoned';
		}

		return objResult;
	};

	// the program as it will run: entries decoded, the budget, the other programs' sizes. Nothing runs.
	this.plan = function()
	{
		var objResult = { arrEntries: jcontrolDisassemble(m_objProgram), intBudget: m_intBudget, arrProgramSizes: [] };
		var intI = 0;

		for (intI = 0; intI < m_arrPrograms.length; intI = intI + 1)
		{
			objResult.arrProgramSizes.push(m_arrPrograms[intI].shape()[0]);
		}

		return objResult;
	};

	// sets the control vector to run; a JMatrix N x 3 or rows for jcontrolAssemble
	this.program = function(varProgram_a)
	{
		m_objProgram = (varProgram_a instanceof JMatrix) ? varProgram_a : jcontrolAssemble(varProgram_a);

		if (m_objProgram.shape() === null || m_objProgram.shape().length !== 2 || m_objProgram.shape()[1] !== 3)
		{
			throw new Error('JControl: a program is an N x 3 matrix');
		}

		return m_objThis;
	};

	// registers another control vector for substitute, returning its ordinal
	this.programRegister = function(varProgram_a)
	{
		m_arrPrograms.push((varProgram_a instanceof JMatrix) ? varProgram_a : jcontrolAssemble(varProgram_a));

		return m_arrPrograms.length - 1;
	};

	// pushes a value on stack n, making the stack if it is new
	// the proof document of the program, entry by entry: the opcode is an allocated operation, the mode is a
	// known mode, the operand is a real value or a mark (a poison operand halts, a ghost steps aside, by the
	// walker's rule), and an immediate goto or call target is an entry of the program. No entry is run.
	this.proof = function()
	{
		var objDocument = new JProof('a control vector of ' + ((m_objProgram === null) ? 0 : m_objProgram.shape()[0]) + ' entries', null, m_objThis.modes());
		var intEntries = (m_objProgram === null) ? 0 : m_objProgram.shape()[0];
		var intI = 0;

		objDocument.check('program', 'a program is loaded, N x 3', function()
		{
			return m_objProgram !== null && m_objProgram.shape() !== null && m_objProgram.shape().length === 2 && m_objProgram.shape()[1] === 3;
		});

		for (intI = 0; intI < intEntries; intI = intI + 1)
		{
			objDocument.check('entry ' + intI + ' operation', 'its opcode names an operation in g_objJControlOperations', jcontrolOpcodeCheck(m_objProgram, intI));
			objDocument.check('entry ' + intI + ' mode', 'its mode is immediate, direct, indirect or accumulator', jcontrolModeCheck(m_objProgram, intI));
			objDocument.check('entry ' + intI + ' operand', 'its operand is a real value or a mark', jcontrolOperandCheck(m_objProgram, intI));
			objDocument.check('entry ' + intI + ' target', 'an immediate goto or call lands on an entry of the program', jcontrolTargetCheck(m_objProgram, intI));
		}

		return objDocument;
	};

	this.push = function(intOrdinal_a, varValue_a)
	{
		if (!m_objStacks.hasOwnProperty(intOrdinal_a))
		{
			m_objStacks[intOrdinal_a] = [];
		}
		else
		{
			doNothing();
		}

		m_objStacks[intOrdinal_a].push(number(varValue_a));

		return m_objThis;
	};

	// pushes a return address for call; pops one for return
	this.returnPop = function()
	{
		if (m_arrReturns.length === 0)
		{
			throw new Error('JControl: return with no call');
		}

		return m_arrReturns.pop();
	};

	this.returnPush = function(intAddress_a)
	{
		m_arrReturns.push(intAddress_a);

		return m_objThis;
	};

	// runs from the current counter until the program ends, halts, is poisoned, or the budget is spent.
	// Returns describe().
	// runs until the program ends, halts, poisons, aborts or the step budget runs out. The callback, if given,
	// is called after every step with this machine and the entry just run; an abort from a cell whose mode says
	// abort halts the run with stoppedAt set to the entry and the node.
	/** @param {number} intBudget_a @param {Function=} fnAfter_a */
	this.run = function(intBudget_a, fnAfter_a)
	{
		var arrShape = null;
		var intOpcode = 0;
		var intMode = 0;
		var objOperand = null;
		var objResolved = null;
		var strName = '';
		var intEntry = 0;

		if (m_objProgram === null)
		{
			throw new Error('JControl: no program set');
		}

		if (intBudget_a % 1 !== 0 || intBudget_a < 1)
		{
			throw new Error('JControl: run needs a step budget');
		}

		if (fnAfter_a !== undefined && typeof fnAfter_a !== 'function')
		{
			throw new Error('JControl: run callback must be a function');
		}

		arrShape = m_objProgram.shape();
		m_intBudget = intBudget_a;
		m_strState = 'running';

		while (m_strState === 'running')
		{
			if (m_intCounter < 0 || m_intCounter >= arrShape[0])
			{
				m_strState = 'ended';
			}
			else if (m_intSteps >= m_intBudget)
			{
				m_strState = 'budget';
			}
			else
			{
				intEntry = m_intCounter;
				intOpcode = m_objProgram.cell([intEntry, 0]).toNumber();
				intMode = m_objProgram.cell([intEntry, 1]).toNumber();
				objOperand = m_objProgram.cell([intEntry, 2]);

				if (intOpcode < 0 || intOpcode >= g_arrJControlOpcodes.length)
				{
					throw new Error('JControl: unknown opcode ' + intOpcode + ' at entry ' + intEntry);
				}

				strName = g_arrJControlOpcodes[intOpcode];
				m_intCounter = m_intCounter + 1;
				m_intSteps = m_intSteps + 1;
				objResolved = resolve(intMode, objOperand);

				if (objResolved.isUndefined() && objResolved.toString() === "#'")
				{
					// a ghost operand: the entry steps aside
					doNothing();
				}
				else if (objResolved.isUndefined())
				{
					m_strState = 'poisoned';
				}
				else
				{
					try
					{
						g_objJControlOperations[strName](m_objThis, objResolved, intEntry);
					}
					catch (objError)
					{
						if (objError.objJNumberAbort === undefined)
						{
							throw objError;
						}

						m_strState = 'aborted';
						m_objStoppedAt = { intEntry: intEntry, strName: strName, objNode: objError.objJNumberAbort };
					}
				}

				if (fnAfter_a !== undefined)
				{
					fnAfter_a(m_objThis, intEntry);
				}
				else
				{
					doNothing();
				}
			}
		}

		return m_objThis.describe();
	};

	// runs a registered control vector to completion in this machine, then returns here
	this.runProgram = function(intOrdinal_a)
	{
		var objSaved = m_objProgram;
		var intSavedCounter = m_intCounter;

		if (intOrdinal_a < 0 || intOrdinal_a >= m_arrPrograms.length)
		{
			throw new Error('JControl: no program ' + intOrdinal_a);
		}

		m_objProgram = m_arrPrograms[intOrdinal_a];
		m_intCounter = 0;
		m_objThis.run(m_intBudget);
		m_objProgram = objSaved;
		m_intCounter = intSavedCounter;

		if (m_strState === 'ended')
		{
			m_strState = 'running';
		}
		else
		{
			doNothing();
		}

		return m_objThis;
	};

	this.setAccumulator = function(varValue_a)
	{
		m_objAccumulator = number(varValue_a);

		return m_objThis;
	};

	// the contents of stack n, bottom first, as a 1-D JMatrix
	this.stack = function(intOrdinal_a)
	{
		var objResult = new JMatrix();
		var intI = 0;

		objResult.mode(m_objMode);

		if (m_objStacks.hasOwnProperty(intOrdinal_a))
		{
			objResult.shape([m_objStacks[intOrdinal_a].length]);

			for (intI = 0; intI < m_objStacks[intOrdinal_a].length; intI = intI + 1)
			{
				objResult.set([intI], m_objStacks[intOrdinal_a][intI]);
			}
		}
		else
		{
			objResult.shape([0]);
		}

		return objResult;
	};

	// where the last run aborted: { intEntry, strName, objNode }, or null
	this.stoppedAt = function()
	{
		return m_objStoppedAt;
	};

	// proof().verify()
	this.verify = function()
	{
		return m_objThis.proof().verify();
	};

	m_objMemory = jmatrix();
	m_objMemory.mode(m_objMode);
	m_objMemory.absence(m_strAbsence);
	m_objAccumulator = number(0);
}

// a control vector (N x 3 JMatrix) from rows of [operation name, mode name, operand]; an operand may be a
// number, a decimal string or a JNumber; a missing operand is 0
function jcontrolAssemble(arrRows_a)
{
	var arrCells = [];
	var objLabels = {};
	var intEntry = 0;
	var intI = 0;
	var intOpcode = 0;
	var varOperand = null;

	// labels: a row that is a string names the entry that follows it; an operand that is a label is its entry
	for (intI = 0; intI < arrRows_a.length; intI = intI + 1)
	{
		if (typeof arrRows_a[intI] === 'string')
		{
			if (objLabels.hasOwnProperty(arrRows_a[intI]))
			{
				throw new Error('JControl: label ' + arrRows_a[intI] + ' defined twice');
			}

			objLabels[arrRows_a[intI]] = intEntry;
		}
		else
		{
			intEntry = intEntry + 1;
		}
	}

	for (intI = 0; intI < arrRows_a.length; intI = intI + 1)
	{
		if (typeof arrRows_a[intI] === 'string')
		{
			doNothingControl();
		}
		else
		{
			intOpcode = jcontrolOpcode(arrRows_a[intI][0]);

			if (!g_objJControlModes.hasOwnProperty(arrRows_a[intI][1]))
			{
				throw new Error('JControl: unknown mode ' + arrRows_a[intI][1] + ' at entry ' + arrCells.length);
			}

			varOperand = (arrRows_a[intI].length > 2) ? arrRows_a[intI][2] : 0;

			if (typeof varOperand === 'string' && objLabels.hasOwnProperty(varOperand))
			{
				varOperand = objLabels[varOperand];
			}
			else
			{
				doNothingControl();
			}

			arrCells.push([intOpcode, g_objJControlModes[arrRows_a[intI][1]], varOperand]);
		}
	}

	return jmatrix(arrCells);
}

// the rows of a control vector as [operation name, mode name, operand string]
function jcontrolDisassemble(objProgram_a)
{
	var arrResult = [];
	var arrShape = objProgram_a.shape();
	var intI = 0;
	var intMode = 0;
	var strMode = '';
	var strKey = '';

	for (intI = 0; intI < arrShape[0]; intI = intI + 1)
	{
		intMode = objProgram_a.cell([intI, 1]).toNumber();
		strMode = '';

		for (strKey in g_objJControlModes)
		{
			if (g_objJControlModes.hasOwnProperty(strKey) && g_objJControlModes[strKey] === intMode)
			{
				strMode = strKey;
			}
			else
			{
				doNothingControl();
			}
		}

		arrResult.push([g_arrJControlOpcodes[objProgram_a.cell([intI, 0]).toNumber()], strMode, objProgram_a.cell([intI, 2]).toString()]);
	}

	return arrResult;
}

// a check that an entry's mode is a known mode
function jcontrolModeCheck(objProgram_a, intEntry_a)
{
	return function()
	{
		var objMode = objProgram_a.cell([intEntry_a, 1]);
		var strKey = '';
		var blnResult = false;

		for (strKey in g_objJControlModes)
		{
			if (g_objJControlModes.hasOwnProperty(strKey) && !objMode.isUndefined() && objMode.equal(g_objJControlModes[strKey]))
			{
				blnResult = true;
			}
			else
			{
				doNothingControl();
			}
		}

		return blnResult;
	};
}

// the opcode of an operation name, allocating one the first time the name is seen
function jcontrolOpcode(strName_a)
{
	var intResult = -1;
	var intI = 0;

	if (!g_objJControlOperations.hasOwnProperty(strName_a))
	{
		throw new Error('JControl: no operation named ' + strName_a);
	}

	for (intI = 0; intI < g_arrJControlOpcodes.length && intResult < 0; intI = intI + 1)
	{
		if (g_arrJControlOpcodes[intI] === strName_a)
		{
			intResult = intI;
		}
		else
		{
			doNothingControl();
		}
	}

	if (intResult < 0)
	{
		g_arrJControlOpcodes.push(strName_a);
		intResult = g_arrJControlOpcodes.length - 1;
	}
	else
	{
		doNothingControl();
	}

	return intResult;
}

// a check that an entry's opcode is allocated to an operation
function jcontrolOpcodeCheck(objProgram_a, intEntry_a)
{
	return function()
	{
		var objOpcode = objProgram_a.cell([intEntry_a, 0]);

		return !objOpcode.isUndefined() && objOpcode.sign() >= 0 && objOpcode.toNumber() < g_arrJControlOpcodes.length && g_objJControlOperations.hasOwnProperty(g_arrJControlOpcodes[objOpcode.toNumber()]);
	};
}

// a check that an entry's operand is a real value or a mark
function jcontrolOperandCheck(objProgram_a, intEntry_a)
{
	return function()
	{
		var objOperand = objProgram_a.cell([intEntry_a, 2]);

		return objOperand !== null && typeof objOperand.valueObject === 'function' && (objOperand.valueObject().strState === 'real' || objOperand.isUndefined());
	};
}

// a check that an immediate goto or call target is an entry of the program (other entries pass)
function jcontrolTargetCheck(objProgram_a, intEntry_a)
{
	return function()
	{
		var objOpcode = objProgram_a.cell([intEntry_a, 0]);
		var objMode = objProgram_a.cell([intEntry_a, 1]);
		var objOperand = objProgram_a.cell([intEntry_a, 2]);
		var strName = (!objOpcode.isUndefined() && objOpcode.toNumber() < g_arrJControlOpcodes.length) ? g_arrJControlOpcodes[objOpcode.toNumber()] : '';
		var blnResult = true;

		if ((strName === 'goto' || strName === 'call') && !objMode.isUndefined() && objMode.equal(g_objJControlModes.immediate) && !objOperand.isUndefined())
		{
			blnResult = objOperand.sign() >= 0 && objOperand.compare(objProgram_a.shape()[0]) < 0;
		}
		else
		{
			doNothingControl();
		}

		return blnResult;
	};
}
if (typeof module !== 'undefined')
{
	module.exports = { JControl: JControl, jcontrolAssemble: jcontrolAssemble, jcontrolDisassemble: jcontrolDisassemble, g_objJControlOperations: g_objJControlOperations, g_objJControlModes: g_objJControlModes, g_arrJControlOpcodes: g_arrJControlOpcodes };
}
