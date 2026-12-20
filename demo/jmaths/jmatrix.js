// JMatrix: a collection of JNumbers indexed by tuples. A shape makes it a matrix (every cell present), no
// shape makes it a map; the same object either way. Calculations, traversals and sets are entries in three
// global registries, so a new kind of any is one function assigned to the registry, never a change to this
// file: g_objJMatrixCalculations, fn(objMatrix_a, varArgument_a, objParameters_a) -> JMatrix or JNumber;
// g_objJMatrixTraversals, fn(objMatrix_a, objParameters_a) -> array of index tuples; g_objJMatrixSets,
// fn(objParameters_a) -> JMatrix.
// Copyright Cyborg Unicorn Pty Ltd
//
// Needs jnumber.js.
//
// Cells are integers. A matrix may declare a scale S: a cell then stands for cell / S, which is how
// probabilities and other fractions are held exactly (default scale 10^9 when scale() is called with nothing).
// A calculation that multiplies two scaled values divides the scale back out; one that divides two of them
// multiplies it back in.
//
// A cell that is not there is read by the matrix's absence policy: 'poison' (the default, the read is #),
// 'ghost' (the read is #', it steps aside) or 'zero'. The two undefined policies switch the cells' JNumbers
// to divideByZero mode, which is what gives the two-run mask of the division paper: run a calculation under
// poison to see which results a hole reaches, under ghost to get the results the present cells support.

var g_objJMatrixCalculations = {};
var g_objJMatrixTraversals = {};
var g_objJMatrixSets = {};
var g_objJMatrixFunctions = {};	// exact scaled functions: fn(objX_a, objDenominator_a, objScale_a, intGuard_a) -> JNumber
var g_objJMatrixBuilding = null;		// the result matrix a calculation is filling, for an abort to hand back partly done
var g_arrJMatrixEachIndices = null;	// the indices an each() is visiting, for an abort to report the cell

// in node the JNumber functions come from jnumber.js; in a page they are already global
var g_objJMatrixAxioms = {};	// what each calculation assumes, as per-node checks for proof(); fn(objMatrix_a, varArgument_a, objParameters_a, objProof_a)

var jnumber;
var jnumberRandomBelow;
var upTack;
var g_objJNumberForm;
var g_intJNumberSieveLimit;
var JProof;

if (typeof jnumber === 'undefined' && typeof require !== 'undefined')
{
	jnumber = require('./jnumber.js').jnumber;
	jnumberRandomBelow = require('./jnumber.js').jnumberRandomBelow;
	upTack = require('./jnumber.js').upTack;
	g_objJNumberForm = require('./jnumber.js').g_objJNumberForm;
	g_intJNumberSieveLimit = require('./jnumber.js').g_intJNumberSieveLimit;
	JProof = require('./jnumber.js').JProof;
}

function doNothingCalculation()
{
}

function doNothingTraversal()
{
}

// add: the argument has this matrix's shape (or both are maps), cell by cell
g_objJMatrixAxioms.add = function(objMatrix_a, varArgument_a, objParameters_a, objProof_a)
{
	jmatrixAxiomSameShape(objMatrix_a, varArgument_a, objProof_a);
};

g_objJMatrixAxioms.gate = function(objMatrix_a, varArgument_a, objParameters_a, objProof_a)
{
	jmatrixAxiomSameShape(objMatrix_a, varArgument_a, objProof_a);
};

g_objJMatrixAxioms.hadamard = function(objMatrix_a, varArgument_a, objParameters_a, objProof_a)
{
	jmatrixAxiomSameShape(objMatrix_a, varArgument_a, objProof_a);
};

// multiply: this is n x m, the argument m x p
g_objJMatrixAxioms.multiply = function(objMatrix_a, varArgument_a, objParameters_a, objProof_a)
{
	var arrA = objMatrix_a.shape();
	var arrB = varArgument_a.shape();

	objProof_a.check('shapes conform', 'this is n x m and the argument is m x p', function()
	{
		return arrA !== null && arrB !== null && arrA.length === 2 && arrB.length === 2 && arrA[1] === arrB[0];
	});
};

// normalise: the total the shares are taken against is not zero
g_objJMatrixAxioms.normalise = function(objMatrix_a, varArgument_a, objParameters_a, objProof_a)
{
	objProof_a.check('total nonzero', 'the sum of the cells (or the total given) is not 0', function()
	{
		var objTotal = (objParameters_a !== null && objParameters_a !== undefined && objParameters_a.total !== undefined) ? jnumber(objParameters_a.total) : objMatrix_a.calculate('sum', null, null);

		return !objTotal.isUndefined() && !objTotal.isZero();
	});
};

// residues: the modulus is not zero
g_objJMatrixAxioms.residues = function(objMatrix_a, varArgument_a, objParameters_a, objProof_a)
{
	objProof_a.check('modulus nonzero', 'm is not 0', function()
	{
		return objParameters_a !== null && objParameters_a !== undefined && objParameters_a.m !== undefined && !jnumber(objParameters_a.m).isZero();
	});
};

// step: the state has n cells, the transition matrix is n x n at the same scale, and every row of it sums
// to the scale (row-stochastic), checked row by row
g_objJMatrixAxioms.step = function(objMatrix_a, varArgument_a, objParameters_a, objProof_a)
{
	var arrShape = objMatrix_a.shape();
	var arrShapeT = varArgument_a.shape();
	var intN = (arrShape === null) ? -1 : ((arrShape.length === 1) ? arrShape[0] : ((arrShape.length === 2 && arrShape[0] === 1) ? arrShape[1] : -1));
	var intI = 0;

	objProof_a.check('shapes conform', 'the state has n cells and the transition matrix is n x n', function()
	{
		return intN > 0 && arrShapeT !== null && arrShapeT.length === 2 && arrShapeT[0] === intN && arrShapeT[1] === intN;
	});
	objProof_a.check('same scale', 'the state and the transition matrix carry the same scale', function()
	{
		return objMatrix_a.scale() === varArgument_a.scale();
	});

	for (intI = 0; intI < intN && arrShapeT !== null && arrShapeT.length === 2 && arrShapeT[0] === intN; intI = intI + 1)
	{
		objProof_a.check('row ' + intI + ' stochastic', 'row ' + intI + ' of the transition matrix sums to the scale', jmatrixAxiomRowSums(varArgument_a, intI));
	}
};

g_objJMatrixAxioms.subtract = function(objMatrix_a, varArgument_a, objParameters_a, objProof_a)
{
	jmatrixAxiomSameShape(objMatrix_a, varArgument_a, objProof_a);
};

// a + b, cell by cell; shapes must match; a map meets a map on the union of keys
g_objJMatrixCalculations.add = function(objMatrix_a, varArgument_a, objParameters_a)
{
	return jmatrixElementwise(objMatrix_a, varArgument_a, 'add');
};

// the adjugate of a square matrix: the transposed cofactors, exact, at the matrix's own scale and cells
g_objJMatrixCalculations.adjugate = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var objBareiss = jmatrixBareiss(objMatrix_a);
	var objResult = jmatrixLike(objMatrix_a);
	var intN = objBareiss.intN;
	var intI = 0;
	var intJ = 0;

	for (intI = 0; intI < intN; intI = intI + 1)
	{
		for (intJ = 0; intJ < intN; intJ = intJ + 1)
		{
			objResult.set([intJ, intI], jnumber(((intI + intJ) % 2 === 0) ? 1 : -1).multiply(jmatrixBareiss(jmatrixMinor(objMatrix_a, intI, intJ)).objDeterminant).result());
		}
	}

	return objResult;
};

// fn(objCell) applied to every cell, in JNumber arithmetic: the map. { fn }, fn given a copy of the cell
g_objJMatrixCalculations.apply = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var objResult = jmatrixLike(objMatrix_a);

	objMatrix_a.each(function(objCell_a, arrIndices_a)
	{
		objResult.set(arrIndices_a, jnumber(objParameters_a.fn(jnumber(objCell_a).mode(objMatrix_a.modes()))));
	});

	return objResult;
};

// the extent of a set as a 2-cell matrix [least, greatest]; holes read by the absence policy
g_objJMatrixCalculations.bounds = function(objMatrix_a, varArgument_a, objParameters_a)
{
	return jmatrix([objMatrix_a.calculate('min', null, null), objMatrix_a.calculate('max', null, null)]);
};

// whether the argument value is a cell, as a JNumber 1 or 0
g_objJMatrixCalculations.contains = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var objValue = jnumber(varArgument_a);
	var blnFound = false;

	objMatrix_a.each(function(objCell_a, arrIndices_a)
	{
		blnFound = blnFound || objCell_a.equal(objValue);
	});

	return jnumber(blnFound ? 1 : 0);
};

// the convolution of two 1-D matrices: the product of the polynomials they are the coefficients of
g_objJMatrixCalculations.convolve = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var arrA = objMatrix_a.toArray(0);
	var arrB = varArgument_a.toArray(0);
	var arrCells = [];
	var intI = 0;
	var intJ = 0;

	if (objMatrix_a.shape() === null || objMatrix_a.shape().length !== 1 || varArgument_a.shape() === null || varArgument_a.shape().length !== 1)
	{
		throw new Error('JMatrix: convolve needs two 1-D matrices');
	}

	for (intI = 0; intI < arrA.length + arrB.length - 1; intI = intI + 1)
	{
		arrCells.push(jnumber(0));
	}

	for (intI = 0; intI < arrA.length; intI = intI + 1)
	{
		for (intJ = 0; intJ < arrB.length; intJ = intJ + 1)
		{
			arrCells[intI + intJ] = jnumber(arrCells[intI + intJ]).add(jnumber(arrA[intI]).mode(objMatrix_a.modes()).multiply(arrB[intJ])).result();
		}
	}

	return jmatrixSetFrom(arrCells, objMatrix_a);
};

// how many cells, as a JNumber
g_objJMatrixCalculations.count = function(objMatrix_a, varArgument_a, objParameters_a)
{
	return jnumber(objMatrix_a.count());
};

// the running sum of a 1-D matrix
g_objJMatrixCalculations.cumulative = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var arrCells = [];
	var objSum = jnumber(0).mode(objMatrix_a.modes());

	jmatrixNeedOneD(objMatrix_a, 'cumulative');
	objMatrix_a.each(function(objCell_a, arrIndices_a)
	{
		objSum = jnumber(objSum).add(objCell_a).result();
		arrCells.push(jnumber(objSum));
	});

	return jmatrixSetFrom(arrCells, objMatrix_a);
};

// the determinant of a square matrix, exact, by Bareiss fraction-free elimination; the scale is divided out
// of the result as the matrix's scale to the power n - 1 (cells are value / S, so det is value-det / S^n;
// returned at scale S means value-det / S^(n-1))
g_objJMatrixCalculations.determinant = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var objBareiss = jmatrixBareiss(objMatrix_a);
	var objResult = objBareiss.objDeterminant;
	var intI = 0;

	for (intI = 1; intI < objBareiss.intN; intI = intI + 1)
	{
		objResult = jnumber(objResult).divide(objMatrix_a.scale()).result();
	}

	return objResult;
};

// the values in this matrix that are not in the argument, each once, ascending
g_objJMatrixCalculations.difference = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var objOther = {};
	var objSeen = {};
	var arrCells = [];

	varArgument_a.each(function(objCell_a, arrIndices_a)
	{
		objOther[objCell_a.toString()] = true;
	});
	objMatrix_a.each(function(objCell_a, arrIndices_a)
	{
		var strKey = objCell_a.toString();

		if (!objOther.hasOwnProperty(strKey) && !objSeen.hasOwnProperty(strKey))
		{
			objSeen[strKey] = true;
			arrCells.push(jnumber(objCell_a));
		}
		else
		{
			doNothingCalculation();
		}
	});

	return jmatrixSetFrom(jmatrixSorted(arrCells), objMatrix_a);
};

// the first differences of a 1-D matrix: n - 1 cells
g_objJMatrixCalculations.differences = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var arrCells = [];
	var objLast = null;

	jmatrixNeedOneD(objMatrix_a, 'differences');
	objMatrix_a.each(function(objCell_a, arrIndices_a)
	{
		if (objLast !== null)
		{
			arrCells.push(jnumber(objCell_a).mode(objMatrix_a.modes()).subtract(objLast).result());
		}
		else
		{
			doNothingCalculation();
		}

		objLast = objCell_a;
	});

	return jmatrixSetFrom(arrCells, objMatrix_a);
};

// the distinct values, each once, in traversal order
g_objJMatrixCalculations.distinct = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var objSeen = {};
	var arrCells = [];

	objMatrix_a.each(function(objCell_a, arrIndices_a)
	{
		var strKey = objCell_a.toString();

		if (!objSeen.hasOwnProperty(strKey))
		{
			objSeen[strKey] = true;
			arrCells.push(jnumber(objCell_a));
		}
		else
		{
			doNothingCalculation();
		}
	});

	return jmatrixSetFrom(arrCells, objMatrix_a);
};

// the cells that pass, as a 1-D matrix in traversal order: { fn } a predicate fn(objCell) -> boolean, or
// { min, max } either bound optional, inclusive
g_objJMatrixCalculations.filter = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var arrCells = [];
	var objMin = (objParameters_a.min !== undefined) ? jnumber(objParameters_a.min) : null;
	var objMax = (objParameters_a.max !== undefined) ? jnumber(objParameters_a.max) : null;
	var blnKeep = false;

	objMatrix_a.each(function(objCell_a, arrIndices_a)
	{
		if (objParameters_a.fn !== undefined)
		{
			blnKeep = objParameters_a.fn(jnumber(objCell_a));
		}
		else
		{
			blnKeep = (objMin === null || objCell_a.compare(objMin) >= 0) && (objMax === null || objCell_a.compare(objMax) <= 0);
		}

		if (blnKeep)
		{
			arrCells.push(jnumber(objCell_a));
		}
		else
		{
			doNothingCalculation();
		}
	});

	return jmatrixSetFrom(arrCells, objMatrix_a);
};

// a matrix whose cells are the argument's cells times each of this matrix's gates (c/c)': 1 where this matrix has a
// non-zero cell, #' where it is zero or missing. The mask of the division paper, section 8.7.
g_objJMatrixCalculations.gate = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var objResult = jmatrixLike(varArgument_a);

	objResult.mode({ divideByZero: true });
	varArgument_a.each(function(objCell_a, arrIndices_a)
	{
		var objGate = null;

		if (objMatrix_a.has(arrIndices_a))
		{
			objGate = upTack(objMatrix_a.cell(arrIndices_a)).mode({ divideByZero: true });
			objGate = jnumber(objGate).mode({ divideByZero: true }).divide(objGate).result();
		}
		else
		{
			objGate = jnumber("#'").mode({ divideByZero: true });
		}

		objResult.set(arrIndices_a, jnumber(objGate).mode({ divideByZero: true }).multiply(jnumber(objCell_a).mode({ divideByZero: true })).result());
	});

	return objResult;
};

// the gcd of every cell, as a JNumber
g_objJMatrixCalculations.gcd = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var objResult = jnumber(0);

	objMatrix_a.each(function(objCell_a, arrIndices_a)
	{
		objResult = jnumber(objResult).gcd(objCell_a);
	});

	return objResult;
};

// a * b, cell by cell (the Hadamard product); scales divide out
g_objJMatrixCalculations.hadamard = function(objMatrix_a, varArgument_a, objParameters_a)
{
	return jmatrixElementwise(objMatrix_a, varArgument_a, 'multiply');
};

// counts per residue class mod m: rows [residue, count] for 0..m-1. { m }
g_objJMatrixCalculations.histogram = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var objResidues = objMatrix_a.calculate('residues', null, objParameters_a);
	var arrCounts = [];
	var arrRows = [];
	var intM = jnumber(objParameters_a.m).toNumber();
	var intI = 0;

	for (intI = 0; intI < intM; intI = intI + 1)
	{
		arrCounts.push(0);
	}

	objResidues.each(function(objCell_a, arrIndices_a)
	{
		if (!objCell_a.isUndefined())
		{
			arrCounts[objCell_a.toNumber()] = arrCounts[objCell_a.toNumber()] + 1;
		}
		else
		{
			doNothingCalculation();
		}
	});

	for (intI = 0; intI < intM; intI = intI + 1)
	{
		arrRows.push([jnumber(intI), jnumber(arrCounts[intI])]);
	}

	return jmatrix(arrRows);
};

// the position of the first cell equal to the argument in a 1-D matrix, as a JNumber, or -1
g_objJMatrixCalculations.indexOf = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var objValue = jnumber(varArgument_a);
	var intResult = -1;

	jmatrixNeedOneD(objMatrix_a, 'indexOf');
	objMatrix_a.each(function(objCell_a, arrIndices_a)
	{
		if (intResult < 0 && objCell_a.equal(objValue))
		{
			intResult = arrIndices_a[0];
		}
		else
		{
			doNothingCalculation();
		}
	});

	return jnumber(intResult);
};

// the values in both, each once, ascending: a 1-D matrix
g_objJMatrixCalculations.intersection = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var objSeen = {};
	var arrCells = [];

	objMatrix_a.each(function(objCell_a, arrIndices_a)
	{
		objSeen[objCell_a.toString()] = true;
	});

	varArgument_a.each(function(objCell_a, arrIndices_a)
	{
		var strKey = objCell_a.toString();

		if (objSeen.hasOwnProperty(strKey) && objSeen[strKey] === true)
		{
			objSeen[strKey] = false;
			arrCells.push(jnumber(objCell_a));
		}
		else
		{
			doNothingCalculation();
		}
	});

	return jmatrixSetFrom(jmatrixSorted(arrCells), objMatrix_a);
};

// the inverse of a square matrix, exact, as far as integers allow: the adjugate (at the matrix's own scale and
// cells), with objDeterminant on the result - inverse = adjugate / determinant, cell by cell, the division
// left to the reader because a cell cannot hold a ratio yet. Throws on a singular matrix.
g_objJMatrixCalculations.inverse = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var objDeterminant = jmatrixBareiss(objMatrix_a).objDeterminant;
	var objResult = null;

	if (objDeterminant.isZero())
	{
		throw new Error('JMatrix: inverse of a singular matrix');
	}

	objResult = objMatrix_a.calculate('adjugate', null, null);
	objResult.objDeterminant = objDeterminant;

	return objResult;
};

// whether every value of this matrix is a value of the argument, as a JNumber 1 or 0
g_objJMatrixCalculations.isSubset = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var objOther = {};
	var blnResult = true;

	varArgument_a.each(function(objCell_a, arrIndices_a)
	{
		objOther[objCell_a.toString()] = true;
	});
	objMatrix_a.each(function(objCell_a, arrIndices_a)
	{
		blnResult = blnResult && objOther.hasOwnProperty(objCell_a.toString());
	});

	return jnumber(blnResult ? 1 : 0);
};

// the Kronecker product of two 2-D matrices: (m p) x (n q), block (i, j) being a_ij times the argument
g_objJMatrixCalculations.kronecker = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var arrA = objMatrix_a.shape();
	var arrB = varArgument_a.shape();
	var objResult = new JMatrix();
	var intI = 0;
	var intJ = 0;
	var intK = 0;
	var intL = 0;

	if (arrA === null || arrB === null || arrA.length !== 2 || arrB.length !== 2)
	{
		throw new Error('JMatrix: kronecker needs two 2-D matrices');
	}

	objResult.shape([arrA[0] * arrB[0], arrA[1] * arrB[1]]);
	objResult.mode(objMatrix_a.modes());
	objResult.scale(objMatrix_a.scale());

	for (intI = 0; intI < arrA[0]; intI = intI + 1)
	{
		for (intJ = 0; intJ < arrA[1]; intJ = intJ + 1)
		{
			for (intK = 0; intK < arrB[0]; intK = intK + 1)
			{
				for (intL = 0; intL < arrB[1]; intL = intL + 1)
				{
					objResult.set([intI * arrB[0] + intK, intJ * arrB[1] + intL], jnumber(objMatrix_a.cell([intI, intJ])).mode(objMatrix_a.modes()).multiply(varArgument_a.cell([intK, intL])).divide(varArgument_a.scale()).result());
				}
			}
		}
	}

	return objResult;
};

// the lcm of every cell, as a JNumber
g_objJMatrixCalculations.lcm = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var objResult = jnumber(1);

	objMatrix_a.each(function(objCell_a, arrIndices_a)
	{
		objResult = jnumber(objResult).lcm(objCell_a);
	});

	return objResult;
};

// the largest cell as a JNumber, over the shape (a hole reads by the absence policy: a poison is the answer,
// a ghost is skipped, a zero competes)
g_objJMatrixCalculations.max = function(objMatrix_a, varArgument_a, objParameters_a)
{
	return jmatrixExtreme(objMatrix_a, 1);
};

// the mean of the cells, floored, as a JNumber (at the matrix's scale)
g_objJMatrixCalculations.mean = function(objMatrix_a, varArgument_a, objParameters_a)
{
	if (objMatrix_a.count() === 0)
	{
		throw new Error('JMatrix: mean of nothing');
	}

	return jnumber(objMatrix_a.calculate('sum', null, null)).mode(objMatrix_a.modes()).divide(objMatrix_a.count()).result();
};

// the median of the cells: the middle value, or the floor of the mean of the two middle values
g_objJMatrixCalculations.median = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var objSorted = objMatrix_a.calculate('sort', null, null);
	var intN = objSorted.count();
	var objResult = null;

	if (intN === 0)
	{
		throw new Error('JMatrix: median of nothing');
	}

	if (intN % 2 === 1)
	{
		objResult = jnumber(objSorted.cell([(intN - 1) / 2]));
	}
	else
	{
		objResult = jnumber(objSorted.cell([intN / 2 - 1])).mode(objMatrix_a.modes()).add(objSorted.cell([intN / 2])).divide(2).result();
	}

	return objResult;
};

// the smallest cell as a JNumber, over the shape, as max
g_objJMatrixCalculations.min = function(objMatrix_a, varArgument_a, objParameters_a)
{
	return jmatrixExtreme(objMatrix_a, -1);
};

// the matrix product of two 2-D matrices: (n x k) times (k x m); the inner dimensions must agree. A scaled
// operand's scale is divided back out of each sum.
g_objJMatrixCalculations.multiply = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var arrShapeA = objMatrix_a.shape();
	var arrShapeB = varArgument_a.shape();
	var objResult = new JMatrix();
	var intI = 0;
	var intJ = 0;
	var intK = 0;
	var objSum = null;
	var intDivisor = 1;

	if (arrShapeA === null || arrShapeB === null || arrShapeA.length !== 2 || arrShapeB.length !== 2)
	{
		throw new Error('JMatrix: multiply needs two 2-D matrices');
	}

	if (arrShapeA[1] !== arrShapeB[0])
	{
		throw new Error('JMatrix: multiply needs ' + arrShapeA.join('x') + ' against ' + arrShapeA[1] + 'x?, got ' + arrShapeB.join('x'));
	}

	objResult.shape([arrShapeA[0], arrShapeB[1]]);
	objResult.mode(objMatrix_a.modes());
	objResult.absence(objMatrix_a.absence());

	// the result keeps the larger scale; the other scale, if any, is divided out
	if (objMatrix_a.scale() >= varArgument_a.scale())
	{
		objResult.scale(objMatrix_a.scale());
		intDivisor = varArgument_a.scale();
	}
	else
	{
		objResult.scale(varArgument_a.scale());
		intDivisor = objMatrix_a.scale();
	}

	for (intI = 0; intI < arrShapeA[0]; intI = intI + 1)
	{
		for (intJ = 0; intJ < arrShapeB[1]; intJ = intJ + 1)
		{
			objSum = jnumber(0).mode(objMatrix_a.modes());

			for (intK = 0; intK < arrShapeA[1]; intK = intK + 1)
			{
				objSum = objSum.add(jnumber(objMatrix_a.cell([intI, intK])).mode(objMatrix_a.modes()).multiply(varArgument_a.cell([intK, intJ])));
			}

			if (intDivisor !== 1)
			{
				objSum = objSum.divide(intDivisor);
			}
			else
			{
				doNothingCalculation();
			}

			g_arrJMatrixEachIndices = [intI, intJ];
			objResult.set([intI, intJ], objSum.result());
		}
	}

	return objResult;
};

// each cell divided by the total so the cells sum to the scale: shares. { total } overrides the divisor.
g_objJMatrixCalculations.normalise = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var objResult = jmatrixLike(objMatrix_a);
	var objTotal = (objParameters_a !== null && objParameters_a !== undefined && objParameters_a.total !== undefined) ? jnumber(objParameters_a.total) : objMatrix_a.calculate('sum', null, null);
	var intScale = objMatrix_a.scale();

	if (objTotal.isZero())
	{
		throw new Error('JMatrix: normalise over a zero total');
	}

	objMatrix_a.each(function(objCell_a, arrIndices_a)
	{
		objResult.set(arrIndices_a, jnumber(objCell_a).mode(objMatrix_a.modes()).multiply(intScale).divide(objTotal).result());
	});

	return objResult;
};

// the outer product of two 1-D matrices: m x n, cell (i, j) = a_i b_j
g_objJMatrixCalculations.outer = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var arrA = objMatrix_a.toArray(0);
	var arrB = varArgument_a.toArray(0);
	var objResult = new JMatrix();
	var intI = 0;
	var intJ = 0;

	jmatrixNeedOneD(objMatrix_a, 'outer');
	jmatrixNeedOneD(varArgument_a, 'outer');
	objResult.shape([arrA.length, arrB.length]);
	objResult.mode(objMatrix_a.modes());
	objResult.scale(objMatrix_a.scale());

	for (intI = 0; intI < arrA.length; intI = intI + 1)
	{
		for (intJ = 0; intJ < arrB.length; intJ = intJ + 1)
		{
			objResult.set([intI, intJ], jnumber(arrA[intI]).mode(objMatrix_a.modes()).multiply(arrB[intJ]).divide(varArgument_a.scale()).result());
		}
	}

	return objResult;
};

// how many values the two matrices have in common, as a JNumber (each value counted once per side it appears on
// the fewer times): P against negP + k is the number of ways to write k as a sum of two primes
g_objJMatrixCalculations.overlap = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var objCounts = {};
	var intResult = 0;
	var strKey = '';

	objMatrix_a.each(function(objCell_a, arrIndices_a)
	{
		strKey = objCell_a.toString();
		objCounts[strKey] = (objCounts.hasOwnProperty(strKey) ? objCounts[strKey] : 0) + 1;
	});

	varArgument_a.each(function(objCell_a, arrIndices_a)
	{
		strKey = objCell_a.toString();

		if (objCounts.hasOwnProperty(strKey) && objCounts[strKey] > 0)
		{
			objCounts[strKey] = objCounts[strKey] - 1;
			intResult = intResult + 1;
		}
		else
		{
			doNothingCalculation();
		}
	});

	return jnumber(intResult);
};

// the Plausibility Engine's roll-up. This matrix is the stance table, clues x hypotheses, each cell 1 (the
// hypothesis supports the clue), -1 (contradicts) or 0 (neutral). The argument is the clue mass vector, a 1-D
// matrix of clues, scaled (mass = weight x status weight). Returns hypotheses x 3: belief S/T, plausibility
// 1 - C/T, point (S + N/2)/T, at the mass scale.
g_objJMatrixCalculations.plausibility = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var arrShape = objMatrix_a.shape();
	var objResult = new JMatrix();
	var objTotal = varArgument_a.calculate('sum', null, null);
	var intScale = varArgument_a.scale();
	var intH = 0;
	var intC = 0;
	var objSupport = null;
	var objContradict = null;
	var objNeutral = null;
	var intStance = 0;

	if (arrShape === null || arrShape.length !== 2 || varArgument_a.shape()[0] !== arrShape[0])
	{
		throw new Error('JMatrix: plausibility needs a clues x hypotheses stance table and a mass vector of the clues');
	}

	if (objTotal.sign() <= 0)
	{
		objTotal = jnumber(intScale);
	}
	else
	{
		doNothingCalculation();
	}

	objResult.shape([arrShape[1], 3]);
	objResult.scale(intScale);

	for (intH = 0; intH < arrShape[1]; intH = intH + 1)
	{
		objSupport = jnumber(0);
		objContradict = jnumber(0);

		for (intC = 0; intC < arrShape[0]; intC = intC + 1)
		{
			intStance = objMatrix_a.cell([intC, intH]).toNumber();

			if (intStance > 0)
			{
				objSupport = objSupport.add(varArgument_a.cell([intC])).result();
			}
			else if (intStance < 0)
			{
				objContradict = objContradict.add(varArgument_a.cell([intC])).result();
			}
			else
			{
				doNothingCalculation();
			}
		}

		objNeutral = jnumber(objTotal).subtract(objSupport).subtract(objContradict).result();

		if (objNeutral.sign() < 0)
		{
			objNeutral = jnumber(0);
		}
		else
		{
			doNothingCalculation();
		}

		g_arrJMatrixEachIndices = [intH, 0];
		objResult.set([intH, 0], jnumber(objSupport).multiply(intScale).divide(objTotal).result());
		objResult.set([intH, 1], jnumber(intScale).subtract(jnumber(objContradict).multiply(intScale).divide(objTotal)).result());
		objResult.set([intH, 2], jnumber(objSupport).multiply(2).add(objNeutral).multiply(intScale).divide(jnumber(objTotal).multiply(2)).result());
	}

	return objResult;
};

// a square matrix to a whole power n >= 0 by repeated multiply (n = 0 is the identity at the scale). { n }
g_objJMatrixCalculations.power = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var arrShape = objMatrix_a.shape();
	var objResult = null;
	var intI = 0;

	if (arrShape === null || arrShape.length !== 2 || arrShape[0] !== arrShape[1])
	{
		throw new Error('JMatrix: power needs a square matrix');
	}

	if (objParameters_a.n % 1 !== 0 || objParameters_a.n < 0)
	{
		throw new Error('JMatrix: power needs a whole n of at least 0');
	}

	objResult = g_objJMatrixSets.identity({ n: arrShape[0], scale: objMatrix_a.scale() });
	objResult.mode(objMatrix_a.modes());

	for (intI = 0; intI < objParameters_a.n; intI = intI + 1)
	{
		objResult = objResult.calculate('multiply', objMatrix_a, null);
	}

	return objResult;
};

// the Probability Engine's roll-up per group. This matrix is groups x 2: column 0 the group value V, column 1 the
// row count n. Parameters: { total: T, k: 8, priors: [per group, scaled, or null for 'use the share'] }.
// Returns groups x 4 at the parameter scale (default 10^9): share V/T, estimate (share n + prior k)/(n + k),
// low max(0, estimate - margin), high min(1, estimate + margin), margin 0.5 / sqrt(n + k), all exact to the scale.
g_objJMatrixCalculations.probabilityRollup = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var arrShape = objMatrix_a.shape();
	var objResult = new JMatrix();
	var intScale = (objParameters_a.scale !== undefined) ? objParameters_a.scale : 1000000000;
	var intK = (objParameters_a.k !== undefined) ? objParameters_a.k : 8;
	var objTotal = jnumber(objParameters_a.total);
	var objScale = jnumber(intScale);
	var objShare = null;
	var objPrior = null;
	var objEstimate = null;
	var objMargin = null;
	var objLow = null;
	var objHigh = null;
	var intN = 0;
	var intG = 0;

	if (arrShape === null || arrShape.length !== 2 || arrShape[1] !== 2)
	{
		throw new Error('JMatrix: probabilityRollup needs groups x 2 (value, count)');
	}

	if (objTotal.sign() <= 0)
	{
		objTotal = jnumber(1);
	}
	else
	{
		doNothingCalculation();
	}

	objResult.shape([arrShape[0], 4]);
	objResult.scale(intScale);

	for (intG = 0; intG < arrShape[0]; intG = intG + 1)
	{
		intN = objMatrix_a.cell([intG, 1]).toNumber();
		objShare = jnumber(objMatrix_a.cell([intG, 0])).multiply(intScale).divide(objTotal).result();
		objPrior = (objParameters_a.priors !== undefined && objParameters_a.priors[intG] !== null && objParameters_a.priors[intG] !== undefined) ? jnumber(objParameters_a.priors[intG]) : objShare;
		objEstimate = jnumber(objShare).multiply(intN).add(jnumber(objPrior).multiply(intK)).divide(intN + intK).result();
		// margin = floor(S / (2 sqrt(n + k))) = floor(sqrt(S^2 / (4 (n + k))))
		objMargin = jnumber(objScale).multiply(objScale).divide(4 * (intN + intK)).result().sqrt();
		objLow = jnumber(objEstimate).subtract(objMargin).result();
		objHigh = jnumber(objEstimate).add(objMargin).result();

		if (objLow.sign() < 0)
		{
			objLow = jnumber(0);
		}
		else
		{
			doNothingCalculation();
		}

		if (objHigh.greaterThan(objScale))
		{
			objHigh = jnumber(intScale);
		}
		else
		{
			doNothingCalculation();
		}

		objResult.set([intG, 0], objShare);
		objResult.set([intG, 1], objEstimate);
		objResult.set([intG, 2], objLow);
		objResult.set([intG, 3], objHigh);
	}

	return objResult;
};

// the product of every cell, as a JNumber (the scale not divided out)
g_objJMatrixCalculations.product = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var objResult = jnumber(1).mode(objMatrix_a.modes());

	objMatrix_a.each(function(objCell_a, arrIndices_a)
	{
		objResult = jnumber(objResult).multiply(objCell_a).result();
	});

	return objResult;
};

// the rank of a 2-D matrix, exact, by fraction-free elimination
g_objJMatrixCalculations.rank = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var arrShape = objMatrix_a.shape();
	var arrRows = [];
	var intRank = 0;
	var intRow = 0;
	var intCol = 0;
	var intI = 0;
	var intJ = 0;
	var intPivot = -1;
	var arrSwap = null;

	if (arrShape === null || arrShape.length !== 2)
	{
		throw new Error('JMatrix: rank needs a 2-D matrix');
	}

	for (intI = 0; intI < arrShape[0]; intI = intI + 1)
	{
		arrRows.push([]);

		for (intJ = 0; intJ < arrShape[1]; intJ = intJ + 1)
		{
			arrRows[intI].push(jnumber(objMatrix_a.cell([intI, intJ])));
		}
	}

	for (intCol = 0; intCol < arrShape[1] && intRow < arrShape[0]; intCol = intCol + 1)
	{
		intPivot = -1;

		for (intI = intRow; intI < arrShape[0] && intPivot < 0; intI = intI + 1)
		{
			if (!arrRows[intI][intCol].isZero())
			{
				intPivot = intI;
			}
			else
			{
				doNothingCalculation();
			}
		}

		if (intPivot >= 0)
		{
			arrSwap = arrRows[intRow];
			arrRows[intRow] = arrRows[intPivot];
			arrRows[intPivot] = arrSwap;

			for (intI = intRow + 1; intI < arrShape[0]; intI = intI + 1)
			{
				for (intJ = intCol + 1; intJ < arrShape[1]; intJ = intJ + 1)
				{
					arrRows[intI][intJ] = jnumber(arrRows[intI][intJ]).multiply(arrRows[intRow][intCol]).subtract(jnumber(arrRows[intI][intCol]).multiply(arrRows[intRow][intJ])).result();
				}

				arrRows[intI][intCol] = jnumber(0);
			}

			intRow = intRow + 1;
			intRank = intRank + 1;
		}
		else
		{
			doNothingCalculation();
		}
	}

	return jnumber(intRank);
};

// every cell mod m, as a non-negative residue: positions on a circle of m places. { m }
g_objJMatrixCalculations.residues = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var objResult = jmatrixLike(objMatrix_a);
	var objM = jnumber(objParameters_a.m);

	objMatrix_a.each(function(objCell_a, arrIndices_a)
	{
		var objValue = jnumber(objCell_a).mode(objMatrix_a.modes()).remainder(objM).result();

		if (objValue.sign() < 0)
		{
			objValue = objValue.add(objM).result();
		}
		else
		{
			doNothingCalculation();
		}

		objResult.set(arrIndices_a, objValue);
	});

	return objResult;
};

// the cells in reverse traversal order, in the same shape
g_objJMatrixCalculations.reverse = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var objResult = jmatrixLike(objMatrix_a);
	var arrIndices = (objMatrix_a.shape() === null) ? objMatrix_a.keys() : objMatrix_a.traverse('all', null);
	var intI = 0;

	for (intI = 0; intI < arrIndices.length; intI = intI + 1)
	{
		objResult.set(arrIndices[intI], jnumber(objMatrix_a.cell(arrIndices[arrIndices.length - 1 - intI])));
	}

	return objResult;
};

// every cell times a JNumber (or number) scalar; a scaled scalar is passed as { value, scale } in the parameters
g_objJMatrixCalculations.scalar = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var objResult = jmatrixLike(objMatrix_a);
	var intDivisor = (objParameters_a !== null && objParameters_a !== undefined && objParameters_a.scale !== undefined) ? objParameters_a.scale : 1;

	objMatrix_a.each(function(objCell_a, arrIndices_a)
	{
		var objValue = jnumber(objCell_a).mode(objMatrix_a.modes()).multiply(varArgument_a);

		if (intDivisor !== 1)
		{
			objValue = objValue.divide(intDivisor);
		}
		else
		{
			doNothingCalculation();
		}

		objResult.set(arrIndices_a, objValue.result());
	});

	return objResult;
};

// every cell plus a constant: a translation of the set. The argument is the constant.
g_objJMatrixCalculations.shift = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var objResult = jmatrixLike(objMatrix_a);

	objMatrix_a.each(function(objCell_a, arrIndices_a)
	{
		objResult.set(arrIndices_a, jnumber(objCell_a).mode(objMatrix_a.modes()).add(varArgument_a).result());
	});

	return objResult;
};

// the cells ascending, as a 1-D matrix
g_objJMatrixCalculations.sort = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var arrCells = [];

	objMatrix_a.each(function(objCell_a, arrIndices_a)
	{
		arrCells.push(jnumber(objCell_a));
	});

	return jmatrixSetFrom(jmatrixSorted(arrCells), objMatrix_a);
};

// one step of a Markov chain: this matrix is the state vector (n cells, 1-D or 1 x n, scaled), the argument
// the row-stochastic transition matrix (n x n, same scale, each row summing to the scale). The product with
// the scale divided out, the units lost to truncation given back to the cells with the largest remainders, so
// the state keeps its mass exactly across any number of steps. The result has the state's shape.
g_objJMatrixCalculations.step = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var arrShape = objMatrix_a.shape();
	var arrShapeT = varArgument_a.shape();
	var blnFlat = (arrShape !== null && arrShape.length === 1);
	var intN = blnFlat ? arrShape[0] : ((arrShape !== null && arrShape.length === 2 && arrShape[0] === 1) ? arrShape[1] : -1);
	var objScale = jnumber(varArgument_a.scale());
	var objResult = jmatrixLike(objMatrix_a);
	var arrNumerators = [];
	var arrQuotients = [];
	var arrRemainders = [];
	var arrOrder = [];
	var objMass = jnumber(0);
	var objSum = null;
	var objLost = null;
	var intI = 0;
	var intJ = 0;

	if (intN < 0 || arrShapeT === null || arrShapeT.length !== 2 || arrShapeT[0] !== intN || arrShapeT[1] !== intN)
	{
		throw new Error('JMatrix: step needs a state of n cells and an n x n transition matrix');
	}

	for (intJ = 0; intJ < intN; intJ = intJ + 1)
	{
		objSum = jnumber(0).mode(objMatrix_a.modes());

		for (intI = 0; intI < intN; intI = intI + 1)
		{
			objSum = objSum.add(jnumber(objMatrix_a.cell(blnFlat ? [intI] : [0, intI])).mode(objMatrix_a.modes()).multiply(varArgument_a.cell([intI, intJ])));
		}

		objSum = objSum.result();
		arrNumerators.push(objSum);
		arrQuotients.push(jnumber(objSum).divide(objScale).result());
		arrRemainders.push(jnumber(objSum).remainder(objScale).result());
		arrOrder.push(intJ);
		objMass = objMass.add(objSum);
	}

	// the units lost: (sum of numerators - sum of truncated quotients * scale) / scale, handed to the largest remainders
	objLost = objMass.result();

	for (intJ = 0; intJ < intN; intJ = intJ + 1)
	{
		objLost = jnumber(objLost).subtract(jnumber(arrQuotients[intJ]).multiply(objScale)).result();
	}

	objLost = jnumber(objLost).divide(objScale).result();
	arrOrder.sort(function(intA_a, intB_a)
	{
		return arrRemainders[intB_a].compare(arrRemainders[intA_a]);
	});

	for (intI = 0; intI < intN && objLost.sign() > 0; intI = intI + 1)
	{
		arrQuotients[arrOrder[intI]] = jnumber(arrQuotients[arrOrder[intI]]).add(1).result();
		objLost = jnumber(objLost).subtract(1).result();
	}

	for (intJ = 0; intJ < intN; intJ = intJ + 1)
	{
		objResult.set(blnFlat ? [intJ] : [0, intJ], arrQuotients[intJ]);
	}

	return objResult;
};

// a - b, cell by cell
g_objJMatrixCalculations.subtract = function(objMatrix_a, varArgument_a, objParameters_a)
{
	return jmatrixElementwise(objMatrix_a, varArgument_a, 'subtract');
};

// the sum over the shape as a JNumber: a hole reads by the absence policy, so a poison-absence matrix with a
// hole sums to #, a ghost-absence one sums what is there (a map, having no shape, sums its present cells)
g_objJMatrixCalculations.sum = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var objResult = jnumber(0).mode(objMatrix_a.modes());
	var arrIndices = objMatrix_a.traverse('all', null);
	var intI = 0;

	for (intI = 0; intI < arrIndices.length; intI = intI + 1)
	{
		objResult = objResult.add(objMatrix_a.cell(arrIndices[intI]));
	}

	return objResult.result();
};

// the values in exactly one of the two matrices, each once, ascending
g_objJMatrixCalculations.symmetricDifference = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var objA = objMatrix_a.calculate('difference', varArgument_a, null);
	var objB = varArgument_a.calculate('difference', objMatrix_a, null);

	return objA.calculate('union', objB, null);
};

// the trace of a square matrix, as a JNumber
g_objJMatrixCalculations.trace = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var arrShape = objMatrix_a.shape();
	var objResult = jnumber(0).mode(objMatrix_a.modes());
	var intI = 0;

	if (arrShape === null || arrShape.length !== 2 || arrShape[0] !== arrShape[1])
	{
		throw new Error('JMatrix: trace needs a square matrix');
	}

	for (intI = 0; intI < arrShape[0]; intI = intI + 1)
	{
		objResult = jnumber(objResult).add(objMatrix_a.cell([intI, intI])).result();
	}

	return objResult;
};

// applies a transformation to points. This matrix is the points, N x D (one point per row); the argument is the
// (D+1) x (D+1) homogeneous transformation (scaled or not). Each point gains a 1, is multiplied by the transpose
// of the transformation, and the result is divided by the transformation's scale. Returns N x D.
g_objJMatrixCalculations.transform = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var arrShape = objMatrix_a.shape();
	var arrShapeT = varArgument_a.shape();
	var objPoints = null;
	var objProduct = null;
	var objResult = new JMatrix();
	var intI = 0;
	var intJ = 0;
	var intD = 0;

	if (arrShape === null || arrShape.length !== 2 || arrShapeT === null || arrShapeT.length !== 2 || arrShapeT[0] !== arrShape[1] + 1 || arrShapeT[1] !== arrShape[1] + 1)
	{
		throw new Error('JMatrix: transform needs points N x D and a (D+1) x (D+1) transformation');
	}

	intD = arrShape[1];
	objPoints = new JMatrix();
	objPoints.shape([arrShape[0], intD + 1]);
	objPoints.scale(objMatrix_a.scale());
	objPoints.mode(objMatrix_a.modes());
	objPoints.absence(objMatrix_a.absence());

	for (intI = 0; intI < arrShape[0]; intI = intI + 1)
	{
		for (intJ = 0; intJ < intD; intJ = intJ + 1)
		{
			objPoints.set([intI, intJ], objMatrix_a.cell([intI, intJ]));
		}

		objPoints.set([intI, intD], objMatrix_a.scale());
	}

	objProduct = objPoints.calculate('multiply', varArgument_a.calculate('transpose', null, null), null);
	objResult.shape([arrShape[0], intD]);
	objResult.scale(objProduct.scale());
	objResult.mode(objMatrix_a.modes());
	objResult.absence(objMatrix_a.absence());

	for (intI = 0; intI < arrShape[0]; intI = intI + 1)
	{
		for (intJ = 0; intJ < intD; intJ = intJ + 1)
		{
			objResult.set([intI, intJ], objProduct.cell([intI, intJ]));
		}
	}

	return objResult;
};

// the transpose of a 2-D matrix
g_objJMatrixCalculations.transpose = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var arrShape = objMatrix_a.shape();
	var objResult = new JMatrix();

	if (arrShape === null || arrShape.length !== 2)
	{
		throw new Error('JMatrix: transpose needs a 2-D matrix');
	}

	objResult.shape([arrShape[1], arrShape[0]]);
	objResult.scale(objMatrix_a.scale());
	objResult.mode(objMatrix_a.modes());
	objResult.absence(objMatrix_a.absence());
	objMatrix_a.each(function(objCell_a, arrIndices_a)
	{
		objResult.set([arrIndices_a[1], arrIndices_a[0]], objCell_a);
	});

	return objResult;
};

// the values in either, each once, ascending: a 1-D matrix
g_objJMatrixCalculations.union = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var objSeen = {};
	var arrCells = [];
	var fnTake = function(objCell_a, arrIndices_a)
	{
		var strKey = objCell_a.toString();

		if (!objSeen.hasOwnProperty(strKey))
		{
			objSeen[strKey] = true;
			arrCells.push(jnumber(objCell_a));
		}
		else
		{
			doNothingCalculation();
		}
	};

	objMatrix_a.each(fnTake);
	varArgument_a.each(fnTake);

	return jmatrixSetFrom(jmatrixSorted(arrCells), objMatrix_a);
};

// cell by cell combine under a callback: fn(objA, objB) -> anything jnumber() takes, over this matrix's cells
// and the argument's at the same indices. { fn }
g_objJMatrixCalculations.zip = function(objMatrix_a, varArgument_a, objParameters_a)
{
	var objResult = jmatrixLike(objMatrix_a);

	objMatrix_a.each(function(objCell_a, arrIndices_a)
	{
		objResult.set(arrIndices_a, jnumber(objParameters_a.fn(jnumber(objCell_a).mode(objMatrix_a.modes()), jnumber(varArgument_a.cell(arrIndices_a)).mode(objMatrix_a.modes()))));
	});

	return objResult;
};

// cos(x / d) at the scale
g_objJMatrixFunctions.cos = function(objX_a, objDenominator_a, objScale_a, intGuard_a)
{
	var objW = jmatrixFixedUnit(objScale_a, intGuard_a);

	return jmatrixFixedRound(jmatrixFixedCos(jmatrixFixedArgument(objX_a, objDenominator_a, objW), objW), jmatrixFixedPower(10, intGuard_a));
};

// exp(x / d) at the scale
g_objJMatrixFunctions.exp = function(objX_a, objDenominator_a, objScale_a, intGuard_a)
{
	var objW = jmatrixFixedUnit(objScale_a, intGuard_a);

	return jmatrixFixedRound(jmatrixFixedExp(jmatrixFixedArgument(objX_a, objDenominator_a, objW), objW), jmatrixFixedPower(10, intGuard_a));
};

// ln(x / d) at the scale; x / d > 0
g_objJMatrixFunctions.log = function(objX_a, objDenominator_a, objScale_a, intGuard_a)
{
	var objW = jmatrixFixedUnit(objScale_a, intGuard_a);

	return jmatrixFixedRound(jmatrixFixedLog(jmatrixFixedArgument(objX_a, objDenominator_a, objW), objW), jmatrixFixedPower(10, intGuard_a));
};

// pi at the scale; x and d are ignored
g_objJMatrixFunctions.pi = function(objX_a, objDenominator_a, objScale_a, intGuard_a)
{
	var objW = jmatrixFixedUnit(objScale_a, intGuard_a);

	return jmatrixFixedRound(jmatrixFixedPi(objW), jmatrixFixedPower(10, intGuard_a));
};

// sin(x / d) at the scale
g_objJMatrixFunctions.sin = function(objX_a, objDenominator_a, objScale_a, intGuard_a)
{
	var objW = jmatrixFixedUnit(objScale_a, intGuard_a);

	return jmatrixFixedRound(jmatrixFixedSin(jmatrixFixedArgument(objX_a, objDenominator_a, objW), objW), jmatrixFixedPower(10, intGuard_a));
};

// sqrt(x / d) at the scale; x / d >= 0
g_objJMatrixFunctions.sqrt = function(objX_a, objDenominator_a, objScale_a, intGuard_a)
{
	var objG = jmatrixFixedPower(10, intGuard_a);
	var objRadicand = null;

	if (objX_a.sign() * objDenominator_a.sign() < 0)
	{
		throw new Error('JMatrix: sqrt of a negative');
	}

	// floor(sqrt(x * scale^2 * G^2 / d)), then rounded down by G
	objRadicand = jnumber(objX_a).abs().multiply(objScale_a).multiply(objScale_a).multiply(objG).multiply(objG).divide(jnumber(objDenominator_a).abs()).result().sqrt();

	return jmatrixFixedRound(objRadicand, objG);
};

// tan(x / d) at the scale: sin over cos at the guarded precision, one rounding; a pole throws
g_objJMatrixFunctions.tan = function(objX_a, objDenominator_a, objScale_a, intGuard_a)
{
	var objW = jmatrixFixedUnit(objScale_a, intGuard_a);
	var objArgument = jmatrixFixedArgument(objX_a, objDenominator_a, objW);
	var objCos = jmatrixFixedCos(objArgument, objW);

	if (objCos.isZero())
	{
		throw new Error('JMatrix: tan at a pole');
	}

	return jmatrixFixedRound(jnumber(jmatrixFixedSin(objArgument, objW)).multiply(objScale_a).result(), objCos);
};

// the Bell numbers: { count }, by the Bell triangle
g_objJMatrixSets.bell = function(objParameters_a)
{
	var arrCells = [];
	var arrRow = [jnumber(1)];
	var arrNext = null;
	var intI = 0;
	var intJ = 0;

	for (intI = 0; intI < objParameters_a.count; intI = intI + 1)
	{
		arrCells.push(jnumber(arrRow[0]));
		arrNext = [jnumber(arrRow[arrRow.length - 1])];

		for (intJ = 0; intJ < arrRow.length; intJ = intJ + 1)
		{
			arrNext.push(jnumber(arrNext[intJ]).add(arrRow[intJ]).result());
		}

		arrRow = arrNext;
	}

	return jmatrix(arrCells);
};

// a 1-D matrix of a callback over the index: { count, fn } with fn(intIndex) -> anything jnumber() takes
g_objJMatrixSets.build = function(objParameters_a)
{
	var arrCells = [];
	var intI = 0;

	for (intI = 0; intI < objParameters_a.count; intI = intI + 1)
	{
		arrCells.push(objParameters_a.fn(intI));
	}

	return jmatrix(arrCells);
};

// the Catalan numbers: { count }, C_0 .. C_(count-1), each from the last exactly
g_objJMatrixSets.catalan = function(objParameters_a)
{
	var arrCells = [];
	var objValue = jnumber(1);
	var intI = 0;

	for (intI = 0; intI < objParameters_a.count; intI = intI + 1)
	{
		arrCells.push(jnumber(objValue));
		objValue = jnumber(objValue).multiply(2 * (2 * intI + 1)).divide(intI + 2).result();
	}

	return jmatrix(arrCells);
};

// the Collatz sequence from a start until it reaches 1, within a step budget: { start, budget }
g_objJMatrixSets.collatz = function(objParameters_a)
{
	var arrCells = [];
	var objValue = jnumber(objParameters_a.start);
	var intSteps = 0;

	if (objValue.sign() <= 0)
	{
		throw new Error('JMatrix: collatz needs a positive start');
	}

	arrCells.push(jnumber(objValue));

	while (!objValue.equal(1) && intSteps < objParameters_a.budget)
	{
		if (jnumber(objValue).remainder(2).result().isZero())
		{
			objValue = jnumber(objValue).divide(2).result();
		}
		else
		{
			objValue = jnumber(objValue).multiply(3).add(1).result();
		}

		arrCells.push(jnumber(objValue));
		intSteps = intSteps + 1;
	}

	if (!objValue.equal(1))
	{
		throw new Error('JMatrix: collatz did not reach 1 within the budget');
	}

	return jmatrix(arrCells);
};

// the composites up to a bound: { upTo }
g_objJMatrixSets.composites = function(objParameters_a)
{
	var arrCells = [];
	var intI = 0;

	for (intI = 4; intI <= objParameters_a.upTo; intI = intI + 1)
	{
		if (!jnumber(intI).isPrime())
		{
			arrCells.push(jnumber(intI));
		}
		else
		{
			doNothingCalculation();
		}
	}

	return jmatrix(arrCells);
};

// every cell the same value: { shape, value }
g_objJMatrixSets.constant = function(objParameters_a)
{
	var objResult = new JMatrix();
	var arrIndices = null;
	var intI = 0;

	objResult.shape(objParameters_a.shape);
	arrIndices = objResult.traverse('all', null);

	for (intI = 0; intI < arrIndices.length; intI = intI + 1)
	{
		objResult.set(arrIndices[intI], objParameters_a.value);
	}

	return objResult;
};

// the partial quotients of p / q as a continued fraction, at most count of them: { p, q, count }
g_objJMatrixSets.continuedFraction = function(objParameters_a)
{
	var arrCells = [];
	var objP = jnumber(objParameters_a.p);
	var objQ = jnumber(objParameters_a.q);
	var objDivision = null;

	if (objQ.isZero())
	{
		throw new Error('JMatrix: continuedFraction needs q not 0');
	}

	while (!objQ.isZero() && arrCells.length < objParameters_a.count)
	{
		objDivision = jnumber(objP).divmod(objQ);

		// floor, not truncation, so the quotients are the standard ones for a negative p
		if (objDivision.objRemainder.sign() < 0)
		{
			objDivision.objQuotient = jnumber(objDivision.objQuotient).subtract(1).result();
			objDivision.objRemainder = jnumber(objDivision.objRemainder).add(objQ).result();
		}
		else
		{
			doNothingCalculation();
		}

		arrCells.push(objDivision.objQuotient);
		objP = objQ;
		objQ = objDivision.objRemainder;
	}

	return jmatrix(arrCells);
};

// count numbers from a start upwards, each coprime to all chosen before it (pairwise gcd 1): a set of a
// defined size with no shared period. { count, from } from defaults to 2. Values are consecutive candidates
// that pass, so for from = 2 the set is the primes; a larger from gives a run of mutually aperiodic numbers.
g_objJMatrixSets.coprime = function(objParameters_a)
{
	var arrCells = [];
	var objValue = jnumber((objParameters_a.from !== undefined) ? objParameters_a.from : 2);
	var blnCoprime = false;
	var intI = 0;

	if (objValue.compare(2) < 0)
	{
		throw new Error('JMatrix: coprime needs from of at least 2');
	}

	while (arrCells.length < objParameters_a.count)
	{
		blnCoprime = true;

		for (intI = 0; intI < arrCells.length && blnCoprime; intI = intI + 1)
		{
			blnCoprime = jnumber(objValue).gcd(arrCells[intI]).equal(1);
		}

		if (blnCoprime)
		{
			arrCells.push(jnumber(objValue));
		}
		else
		{
			doNothingCalculation();
		}

		objValue = jnumber(objValue).add(1).result();
	}

	return jmatrix(arrCells);
};

// the digits of n in a radix, most significant first: { n, radix }
g_objJMatrixSets.digits = function(objParameters_a)
{
	var arrDigits = [];
	var objN = jnumber(objParameters_a.n).abs();
	var objRadix = jnumber(objParameters_a.radix);
	var objDivision = null;

	if (objRadix.compare(2) < 0)
	{
		throw new Error('JMatrix: digits needs a radix of at least 2');
	}

	if (objN.isZero())
	{
		arrDigits.push(jnumber(0));
	}
	else
	{
		while (!objN.isZero())
		{
			objDivision = jnumber(objN).divmod(objRadix);
			arrDigits.push(objDivision.objRemainder);
			objN = objDivision.objQuotient;
		}

		arrDigits.reverse();
	}

	return jmatrix(arrDigits);
};

// the divisors of n, ascending: { n }, by factorisation
g_objJMatrixSets.divisors = function(objParameters_a)
{
	var objFactors = g_objJMatrixSets.factors(objParameters_a);
	var arrDivisors = [jnumber(1)];
	var arrNext = null;
	var objPower = null;
	var intI = 0;
	var intJ = 0;
	var intK = 0;

	for (intI = 0; intI < objFactors.shape()[0]; intI = intI + 1)
	{
		arrNext = [];
		objPower = jnumber(1);

		for (intJ = 0; intJ <= objFactors.cell([intI, 1]).toNumber(); intJ = intJ + 1)
		{
			for (intK = 0; intK < arrDivisors.length; intK = intK + 1)
			{
				arrNext.push(jnumber(arrDivisors[intK]).multiply(objPower).result());
			}

			objPower = jnumber(objPower).multiply(objFactors.cell([intI, 0])).result();
		}

		arrDivisors = arrNext;
	}

	return jmatrix(jmatrixSorted(arrDivisors));
};

// the prime factorisation of n > 0 as rows [prime, exponent], ascending: { n }. Trial division by the sieve
// primes (to 10^7), then the cofactor is accepted as prime if isPrime says so, else the set throws: beyond
// what trial division reaches, this library does not guess
g_objJMatrixSets.factors = function(objParameters_a)
{
	var arrRows = [];
	var objN = jnumber(objParameters_a.n);
	var intP = 0;
	var intExponent = 0;
	var objSquare = null;

	if (objN.sign() <= 0)
	{
		throw new Error('JMatrix: factors needs n > 0');
	}

	for (intP = 2; intP <= g_intJNumberSieveLimit && !objN.equal(1); intP = intP + ((intP === 2) ? 1 : 2))
	{
		objSquare = jnumber(intP).multiply(intP).result();

		if (objSquare.compare(objN) > 0)
		{
			intP = g_intJNumberSieveLimit + 1;
		}
		else if (jnumber(intP).isPrime())
		{
			intExponent = 0;

			while (jnumber(objN).remainder(intP).result().isZero())
			{
				objN = jnumber(objN).divide(intP).result();
				intExponent = intExponent + 1;
			}

			if (intExponent > 0)
			{
				arrRows.push([jnumber(intP), jnumber(intExponent)]);
			}
			else
			{
				doNothingCalculation();
			}
		}
		else
		{
			doNothingCalculation();
		}
	}

	if (!objN.equal(1))
	{
		if (jnumber(objN).isPrime())
		{
			arrRows.push([jnumber(objN), jnumber(1)]);
		}
		else
		{
			throw new Error('JMatrix: a cofactor beyond trial division: ' + objN.toString());
		}
	}
	else
	{
		doNothingCalculation();
	}

	return jmatrix(arrRows);
};

// the Fibonacci numbers: { count }
g_objJMatrixSets.fibonacci = function(objParameters_a)
{
	var arrCells = [];
	var objA = jnumber(0);
	var objB = jnumber(1);
	var objT = null;
	var intI = 0;

	for (intI = 0; intI < objParameters_a.count; intI = intI + 1)
	{
		arrCells.push(jnumber(objA));
		objT = jnumber(objA).add(objB).result();
		objA = objB;
		objB = objT;
	}

	return jmatrix(arrCells);
};

// a function of x sampled into scaled integers, exactly: { count, fn, scale, from, step, denominator, guard }.
// x runs over (from + i * step) / denominator for i = 0..count-1 (from 0, step 1, denominator 1 unless given;
// all integers, so pi / 8 is from = round(pi * 10^12), denominator = 8 * 10^12). fn is a name from
// g_objJMatrixFunctions ('sin', 'cos', 'tan', 'exp', 'log', 'sqrt', 'pi') or a function(objX, objDenominator,
// objScale, intGuard) -> JNumber; each cell is round(fn(x) * scale), computed in JNumber arithmetic with guard
// extra digits (15 unless given) and rounded once, and the matrix carries scale. No doubles anywhere.
g_objJMatrixSets.fill = function(objParameters_a)
{
	var arrCells = [];
	var fnOf = (typeof objParameters_a.fn === 'function') ? objParameters_a.fn : g_objJMatrixFunctions[objParameters_a.fn];
	var objScale = jnumber((objParameters_a.scale !== undefined) ? objParameters_a.scale : 1);
	var objFrom = jnumber((objParameters_a.from !== undefined) ? objParameters_a.from : 0);
	var objStep = jnumber((objParameters_a.step !== undefined) ? objParameters_a.step : 1);
	var objDenominator = jnumber((objParameters_a.denominator !== undefined) ? objParameters_a.denominator : 1);
	var intGuard = (objParameters_a.guard !== undefined) ? objParameters_a.guard : 15;
	var objX = jnumber(objFrom);
	var objResult = null;
	var intI = 0;

	if (typeof fnOf !== 'function')
	{
		throw new Error('JMatrix: fill needs a function or the name of one in g_objJMatrixFunctions');
	}

	for (intI = 0; intI < objParameters_a.count; intI = intI + 1)
	{
		arrCells.push(jnumber(fnOf(jnumber(objX), objDenominator, objScale, intGuard)));
		objX = jnumber(objX).add(objStep).result();
	}

	objResult = jmatrix(arrCells);
	objResult.scale(objScale.toNumber());

	return objResult;
};

// a geometric progression: { from, ratio, count }
g_objJMatrixSets.geometric = function(objParameters_a)
{
	var arrCells = [];
	var objValue = jnumber(objParameters_a.from);
	var intI = 0;

	for (intI = 0; intI < objParameters_a.count; intI = intI + 1)
	{
		arrCells.push(jnumber(objValue));
		objValue = jnumber(objValue).multiply(objParameters_a.ratio).result();
	}

	return jmatrix(arrCells);
};

g_objJMatrixSets.harmonicDenominators = function(objParameters_a)
{
	return jmatrixHarmonic(objParameters_a.count, false);
};

// the numerators of the harmonic numbers H_1 .. H_count in lowest terms: { count }; the denominators are the
// matching set 'harmonicDenominators'
g_objJMatrixSets.harmonicNumerators = function(objParameters_a)
{
	return jmatrixHarmonic(objParameters_a.count, true);
};

// the n x n identity, scaled if a scale is given: { n, scale }
g_objJMatrixSets.identity = function(objParameters_a)
{
	var intScale = (objParameters_a.scale !== undefined) ? objParameters_a.scale : 1;
	var objResult = g_objJMatrixSets.constant({ shape: [objParameters_a.n, objParameters_a.n], value: 0 });
	var intI = 0;

	for (intI = 0; intI < objParameters_a.n; intI = intI + 1)
	{
		objResult.set([intI, intI], intScale);
	}

	objResult.scale(intScale);

	return objResult;
};

// inverse primes of the paper, finitely: p_n + negP(N - n + 1) for n = 1..N, so the lowest prime meets the
// farthest negative prime. { N }. Needs negativePrimes on the result, which it sets.
g_objJMatrixSets.invP = function(objParameters_a)
{
	var objP = g_objJMatrixSets.primes({ set: 'P', count: objParameters_a.N });
	var objNegP = g_objJMatrixSets.primes({ set: 'negP', count: objParameters_a.N }).walk('reverse', null);

	return objP.calculate('add', objNegP, null);
};

// the Lucas numbers: { count }
g_objJMatrixSets.lucas = function(objParameters_a)
{
	var arrCells = [];
	var objA = jnumber(2);
	var objB = jnumber(1);
	var objT = null;
	var intI = 0;

	for (intI = 0; intI < objParameters_a.count; intI = intI + 1)
	{
		arrCells.push(jnumber(objA));
		objT = jnumber(objA).add(objB).result();
		objA = objB;
		objB = objT;
	}

	return jmatrix(arrCells);
};

// the Moebius function mu(1) .. mu(count): { count }
g_objJMatrixSets.moebius = function(objParameters_a)
{
	var arrCells = [];
	var objFactors = null;
	var blnSquarefree = true;
	var intI = 0;
	var intJ = 0;

	for (intI = 1; intI <= objParameters_a.count; intI = intI + 1)
	{
		objFactors = g_objJMatrixSets.factors({ n: intI });
		blnSquarefree = true;

		for (intJ = 0; intJ < objFactors.shape()[0]; intJ = intJ + 1)
		{
			blnSquarefree = blnSquarefree && objFactors.cell([intJ, 1]).equal(1);
		}

		arrCells.push(jnumber(blnSquarefree ? ((objFactors.shape()[0] % 2 === 0) ? 1 : -1) : 0));
	}

	return jmatrix(arrCells);
};

// the partition numbers p(0) .. p(count-1): { count }, by Euler's pentagonal recurrence
g_objJMatrixSets.partitions = function(objParameters_a)
{
	var arrP = [jnumber(1)];
	var objSum = null;
	var intN = 0;
	var intK = 0;
	var intG = 0;
	var intSign = 0;

	for (intN = 1; intN < objParameters_a.count; intN = intN + 1)
	{
		objSum = jnumber(0);
		intK = 1;
		intG = 1;

		while (intG <= intN)
		{
			intSign = (intK % 2 === 1) ? 1 : -1;
			objSum = jnumber(objSum).add(jnumber(arrP[intN - intG]).multiply(intSign)).result();
			intG = intK * (3 * intK + 1) / 2;

			if (intG <= intN)
			{
				objSum = jnumber(objSum).add(jnumber(arrP[intN - intG]).multiply(intSign)).result();
			}
			else
			{
				doNothingCalculation();
			}

			intK = intK + 1;
			intG = intK * (3 * intK - 1) / 2;
		}

		arrP.push(objSum);
	}

	return jmatrix(arrP.slice(0, objParameters_a.count));
};

// the Pell numbers: { count }
g_objJMatrixSets.pell = function(objParameters_a)
{
	var arrCells = [];
	var objA = jnumber(0);
	var objB = jnumber(1);
	var objT = null;
	var intI = 0;

	for (intI = 0; intI < objParameters_a.count; intI = intI + 1)
	{
		arrCells.push(jnumber(objA));
		objT = jnumber(objB).multiply(2).add(objA).result();
		objA = objB;
		objB = objT;
	}

	return jmatrix(arrCells);
};

// p(x) for x = 0 .. count-1 in exact arithmetic: { coefficients: [c0, c1, ...], count }
g_objJMatrixSets.polynomial = function(objParameters_a)
{
	var arrCells = [];
	var objValue = null;
	var intX = 0;
	var intI = 0;

	for (intX = 0; intX < objParameters_a.count; intX = intX + 1)
	{
		objValue = jnumber(0);

		for (intI = objParameters_a.coefficients.length - 1; intI >= 0; intI = intI - 1)
		{
			objValue = jnumber(objValue).multiply(intX).add(objParameters_a.coefficients[intI]).result();
		}

		arrCells.push(objValue);
	}

	return jmatrix(arrCells);
};

// powers of a base: { base, count } gives base^0 .. base^(count-1)
g_objJMatrixSets.powers = function(objParameters_a)
{
	var arrCells = [];
	var objValue = jnumber(1);
	var intI = 0;

	for (intI = 0; intI < objParameters_a.count; intI = intI + 1)
	{
		arrCells.push(jnumber(objValue));
		objValue = jnumber(objValue).multiply(objParameters_a.base).result();
	}

	return jmatrix(arrCells);
};

// the primes as an index set: { set: 'P' or 'negP', count } the first count members by ordinal, or
// { set, upTo } every member whose magnitude is at most upTo. negP needs negativePrimes on, which the result
// carries. Within JNumber's sieve.
g_objJMatrixSets.primes = function(objParameters_a)
{
	var arrCells = [];
	var strSet = (objParameters_a.set !== undefined) ? objParameters_a.set : 'P';
	var intSign = (strSet === 'negP') ? -1 : 1;
	var objResult = null;
	var objN = null;
	var intI = 0;

	if (strSet !== 'P' && strSet !== 'negP')
	{
		throw new Error('JMatrix: primes set must be P or negP');
	}

	if (objParameters_a.count !== undefined)
	{
		for (intI = 1; intI <= objParameters_a.count; intI = intI + 1)
		{
			arrCells.push(jnumber(0).mode({ negativePrimes: true }).nthPrime(intI * intSign));
		}
	}
	else if (objParameters_a.upTo !== undefined)
	{
		for (intI = 2; intI <= objParameters_a.upTo; intI = intI + 1)
		{
			objN = jnumber(intI);

			if (objN.isPrime())
			{
				arrCells.push(jnumber(intI * intSign));
			}
			else
			{
				doNothingCalculation();
			}
		}
	}
	else
	{
		throw new Error('JMatrix: primes needs count or upTo');
	}

	objResult = jmatrix(arrCells);
	objResult.mode({ negativePrimes: true });

	return objResult;
};

// the cartesian product of two 1-D matrices as rows [a, b], a outer: { a, b }; or with fn, a 1-D matrix of
// fn(a, b) over the pairs
g_objJMatrixSets.product = function(objParameters_a)
{
	var arrA = objParameters_a.a.toArray(0);
	var arrB = objParameters_a.b.toArray(0);
	var arrRows = [];
	var intI = 0;
	var intJ = 0;

	for (intI = 0; intI < arrA.length; intI = intI + 1)
	{
		for (intJ = 0; intJ < arrB.length; intJ = intJ + 1)
		{
			if (objParameters_a.fn !== undefined)
			{
				arrRows.push(jnumber(objParameters_a.fn(jnumber(arrA[intI]), jnumber(arrB[intJ]))));
			}
			else
			{
				arrRows.push([jnumber(arrA[intI]), jnumber(arrB[intJ])]);
			}
		}
	}

	return jmatrix(arrRows);
};

// the primitive Pythagorean triples with hypotenuse at most upTo, as rows [a, b, c] with a < b, ascending by
// c then a: { upTo }, by Euclid's formula
g_objJMatrixSets.pythagorean = function(objParameters_a)
{
	var arrRows = [];
	var intM = 0;
	var intN = 0;
	var intA = 0;
	var intB = 0;
	var intC = 0;

	for (intM = 2; intM * intM <= objParameters_a.upTo; intM = intM + 1)
	{
		for (intN = 1; intN < intM; intN = intN + 1)
		{
			intC = intM * intM + intN * intN;

			if (intC <= objParameters_a.upTo && (intM - intN) % 2 === 1 && jnumber(intM).gcd(intN).equal(1))
			{
				intA = intM * intM - intN * intN;
				intB = 2 * intM * intN;
				arrRows.push([jnumber(Math.min(intA, intB)), jnumber(Math.max(intA, intB)), jnumber(intC)]);
			}
			else
			{
				doNothingCalculation();
			}
		}
	}

	arrRows.sort(function(arrX_a, arrY_a)
	{
		var intCompare = arrX_a[2].compare(arrY_a[2]);

		return (intCompare !== 0) ? intCompare : arrX_a[0].compare(arrY_a[0]);
	});

	return jmatrix(arrRows);
};

// count random values of the trits given, from the library's seeded generator: { count, trits }
g_objJMatrixSets.random = function(objParameters_a)
{
	var arrCells = [];
	var intI = 0;

	for (intI = 0; intI < objParameters_a.count; intI = intI + 1)
	{
		arrCells.push(jnumber(0).random(objParameters_a.trits));
	}

	return jmatrix(arrCells);
};

// an arithmetic progression: { from, to, step } inclusive of to when it lands on it
g_objJMatrixSets.range = function(objParameters_a)
{
	var arrCells = [];
	var objValue = jnumber(objParameters_a.from);
	var objTo = jnumber(objParameters_a.to);
	var intStep = (objParameters_a.step !== undefined) ? objParameters_a.step : 1;
	var intDirection = (intStep > 0) ? 1 : -1;

	if (intStep === 0)
	{
		throw new Error('JMatrix: range step cannot be 0');
	}

	while (objValue.compare(objTo) * intDirection <= 0)
	{
		arrCells.push(jnumber(objValue));
		objValue = jnumber(objValue).add(intStep).result();
	}

	return jmatrix(arrCells);
};

// the semiprimes (a product of exactly two primes, equal allowed) up to a bound: { upTo }
g_objJMatrixSets.semiprimes = function(objParameters_a)
{
	var arrCells = [];
	var objFactors = null;
	var intI = 0;
	var intJ = 0;
	var intPrimes = 0;

	for (intI = 4; intI <= objParameters_a.upTo; intI = intI + 1)
	{
		objFactors = g_objJMatrixSets.factors({ n: intI });
		intPrimes = 0;

		for (intJ = 0; intJ < objFactors.shape()[0]; intJ = intJ + 1)
		{
			intPrimes = intPrimes + objFactors.cell([intJ, 1]).toNumber();
		}

		if (intPrimes === 2)
		{
			arrCells.push(jnumber(intI));
		}
		else
		{
			doNothingCalculation();
		}
	}

	return jmatrix(arrCells);
};

// the sum of divisors sigma(1) .. sigma(count): { count }
g_objJMatrixSets.sigma = function(objParameters_a)
{
	var arrCells = [];
	var intI = 0;

	for (intI = 1; intI <= objParameters_a.count; intI = intI + 1)
	{
		arrCells.push(g_objJMatrixSets.divisors({ n: intI }).calculate('sum', null, null));
	}

	return jmatrix(arrCells);
};

// the squarefree numbers up to a bound: { upTo }
g_objJMatrixSets.squarefree = function(objParameters_a)
{
	var arrCells = [];
	var objMoebius = g_objJMatrixSets.moebius({ count: objParameters_a.upTo });
	var intI = 0;

	for (intI = 1; intI <= objParameters_a.upTo; intI = intI + 1)
	{
		if (!objMoebius.cell([intI - 1]).isZero())
		{
			arrCells.push(jnumber(intI));
		}
		else
		{
			doNothingCalculation();
		}
	}

	return jmatrix(arrCells);
};

// the squares: { count } gives 0^2 .. (count-1)^2
g_objJMatrixSets.squares = function(objParameters_a)
{
	var arrCells = [];
	var intI = 0;

	for (intI = 0; intI < objParameters_a.count; intI = intI + 1)
	{
		arrCells.push(jnumber(intI).multiply(intI).result());
	}

	return jmatrix(arrCells);
};

// Euler's totient phi(1) .. phi(count): { count }
g_objJMatrixSets.totients = function(objParameters_a)
{
	var arrCells = [];
	var objFactors = null;
	var objPhi = null;
	var intI = 0;
	var intJ = 0;

	for (intI = 1; intI <= objParameters_a.count; intI = intI + 1)
	{
		objFactors = g_objJMatrixSets.factors({ n: intI });
		objPhi = jnumber(intI);

		for (intJ = 0; intJ < objFactors.shape()[0]; intJ = intJ + 1)
		{
			objPhi = jnumber(objPhi).divide(objFactors.cell([intJ, 0])).multiply(jnumber(objFactors.cell([intJ, 0])).subtract(1)).result();
		}

		arrCells.push(objPhi);
	}

	return jmatrix(arrCells);
};

// the triangular numbers: { count }
g_objJMatrixSets.triangular = function(objParameters_a)
{
	var arrCells = [];
	var objValue = jnumber(0);
	var intI = 0;

	for (intI = 0; intI < objParameters_a.count; intI = intI + 1)
	{
		objValue = jnumber(objValue).add(intI).result();
		arrCells.push(jnumber(objValue));
	}

	return jmatrix(arrCells);
};

// the trits of n, most significant first, as -1, 0, 1: { n }
g_objJMatrixSets.trits = function(objParameters_a)
{
	var strTrits = jnumber(objParameters_a.n).result(g_objJNumberForm.trits);
	var arrCells = [];
	var intI = 0;

	for (intI = 0; intI < strTrits.length; intI = intI + 1)
	{
		if (strTrits.charAt(intI) === '+' || strTrits.charAt(intI) === '-' || strTrits.charAt(intI) === '0')
		{
			arrCells.push(jnumber((strTrits.charAt(intI) === '+') ? 1 : ((strTrits.charAt(intI) === '-') ? -1 : 0)));
		}
		else
		{
			doNothingCalculation();
		}
	}

	return jmatrix(arrCells);
};

// every cell of the shape, row-major
g_objJMatrixTraversals.all = function(objMatrix_a, objParameters_a)
{
	var arrShape = objMatrix_a.shape();
	var arrResult = [];

	function walk(arrPrefix_a)
	{
		var intJ = 0;

		if (arrPrefix_a.length === arrShape.length)
		{
			arrResult.push(arrPrefix_a);
		}
		else
		{
			for (intJ = 0; intJ < arrShape[arrPrefix_a.length]; intJ = intJ + 1)
			{
				walk(arrPrefix_a.concat([intJ]));
			}
		}
	}

	if (arrShape === null)
	{
		arrResult = objMatrix_a.keys();
	}
	else
	{
		walk([]);
	}

	return arrResult;
};

// column j of a 2-D matrix: { column: j }
g_objJMatrixTraversals.column = function(objMatrix_a, objParameters_a)
{
	var arrShape = objMatrix_a.shape();

	return objMatrix_a.traverse('line', { origin: [0, objParameters_a.column], direction: [1, 0], count: arrShape[0] });
};

// the main diagonal of a square 2-D matrix
g_objJMatrixTraversals.diagonal = function(objMatrix_a, objParameters_a)
{
	var arrShape = objMatrix_a.shape();

	return objMatrix_a.traverse('line', { origin: [0, 0], direction: [1, 1], count: Math.min(arrShape[0], arrShape[1]) });
};

// every nth cell of a 1-D matrix from an offset: { n, offset }
g_objJMatrixTraversals.everyNth = function(objMatrix_a, objParameters_a)
{
	var arrShape = objMatrix_a.shape();
	var intOffset = (objParameters_a.offset !== undefined) ? objParameters_a.offset : 0;

	if (arrShape === null || arrShape.length !== 1)
	{
		throw new Error('JMatrix: everyNth needs a 1-D matrix');
	}

	return objMatrix_a.traverse('line', { origin: [intOffset], direction: [objParameters_a.n], count: Math.floor((arrShape[0] - 1 - intOffset) / objParameters_a.n) + 1 });
};

// origin + k * direction for k = 0 .. count - 1, in any number of dimensions: { origin, direction, count, wrap }.
// Leaving the shape is an error unless wrap is true, when each index wraps modulo its extent.
g_objJMatrixTraversals.line = function(objMatrix_a, objParameters_a)
{
	var arrShape = objMatrix_a.shape();
	var arrResult = [];
	var arrIndex = null;
	var intK = 0;
	var intD = 0;
	var blnWrap = objParameters_a.wrap === true;

	if (arrShape === null)
	{
		throw new Error('JMatrix: a line needs a shape');
	}

	if (objParameters_a.origin.length !== arrShape.length || objParameters_a.direction.length !== arrShape.length)
	{
		throw new Error('JMatrix: origin and direction must have one entry per dimension');
	}

	for (intK = 0; intK < objParameters_a.count; intK = intK + 1)
	{
		arrIndex = [];

		for (intD = 0; intD < arrShape.length; intD = intD + 1)
		{
			arrIndex.push(objParameters_a.origin[intD] + intK * objParameters_a.direction[intD]);

			if (arrIndex[intD] < 0 || arrIndex[intD] >= arrShape[intD])
			{
				if (blnWrap)
				{
					arrIndex[intD] = ((arrIndex[intD] % arrShape[intD]) + arrShape[intD]) % arrShape[intD];
				}
				else
				{
					throw new Error('JMatrix: line leaves the shape at step ' + intK);
				}
			}
			else
			{
				doNothingTraversal();
			}
		}

		arrResult.push(arrIndex);
	}

	return arrResult;
};

// a 1-D matrix from its far end: counting from infinity, finitely
g_objJMatrixTraversals.reverse = function(objMatrix_a, objParameters_a)
{
	var arrShape = objMatrix_a.shape();

	if (arrShape === null || arrShape.length !== 1)
	{
		throw new Error('JMatrix: reverse needs a 1-D matrix');
	}

	return objMatrix_a.traverse('line', { origin: [arrShape[0] - 1], direction: [-1], count: arrShape[0] });
};

// row i of a 2-D matrix: { row: i }
g_objJMatrixTraversals.row = function(objMatrix_a, objParameters_a)
{
	var arrShape = objMatrix_a.shape();

	return objMatrix_a.traverse('line', { origin: [objParameters_a.row, 0], direction: [0, 1], count: arrShape[1] });
};

// the cells of a 1-D matrix in a random order (a Fisher-Yates shuffle on the library's seeded generator)
g_objJMatrixTraversals.shuffle = function(objMatrix_a, objParameters_a)
{
	var arrIndices = objMatrix_a.traverse('all', null);
	var arrSwap = null;
	var intI = 0;
	var intJ = 0;

	for (intI = arrIndices.length - 1; intI > 0; intI = intI - 1)
	{
		intJ = jnumberRandomBelow(intI + 1);
		arrSwap = arrIndices[intI];
		arrIndices[intI] = arrIndices[intJ];
		arrIndices[intJ] = arrSwap;
	}

	return arrIndices;
};

/** @constructor */
function JMatrix()
{
	var m_objThis = this;

	var m_objCells = {};		// 'i,j' -> JNumber
	var m_arrShape = null;		// [rows, cols, ...] or null for a map
	var m_intScale = 1;		// a cell stands for cell / m_intScale
	var m_strAbsence = 'poison';	// what a missing cell reads as: poison, ghost or zero
	var m_objMode = { divideByZero: true, infinitesimal: false, negativePrimes: false, onPoison: 'carry', onGhost: 'carry' };	// poison absence needs divideByZero
	var m_objStoppedAt = null;	// where a calculation aborted: { arrIndices, objNode }, or null

	// private

	function doNothing()
	{
	}

	function indexKey(arrIndices_a)
	{
		return arrIndices_a.join(',');
	}

	function indexParse(strKey_a)
	{
		var arrResult = strKey_a.split(',');
		var intI = 0;

		for (intI = 0; intI < arrResult.length; intI = intI + 1)
		{
			arrResult[intI] = parseInt(arrResult[intI], 10);
		}

		return arrResult;
	}

	function inShape(arrIndices_a)
	{
		var blnResult = true;
		var intI = 0;

		if (m_arrShape !== null)
		{
			if (arrIndices_a.length !== m_arrShape.length)
			{
				blnResult = false;
			}
			else
			{
				for (intI = 0; intI < arrIndices_a.length && blnResult; intI = intI + 1)
				{
					if (arrIndices_a[intI] < 0 || arrIndices_a[intI] >= m_arrShape[intI] || arrIndices_a[intI] % 1 !== 0)
					{
						blnResult = false;
					}
					else
					{
						doNothing();
					}
				}
			}
		}
		else
		{
			doNothing();
		}

		return blnResult;
	}

	// a fresh JNumber in this matrix's mode
	function number(varValue_a)
	{
		return jnumber(varValue_a).mode(m_objMode);
	}

	// public

	// the absence policy: 'poison', 'ghost' or 'zero'. With no argument, reads it.
	this.absence = function(strPolicy_a)
	{
		var varResult = m_strAbsence;

		if (strPolicy_a !== undefined)
		{
			if (strPolicy_a !== 'poison' && strPolicy_a !== 'ghost' && strPolicy_a !== 'zero')
			{
				throw new Error('JMatrix: absence must be poison, ghost or zero');
			}

			m_strAbsence = strPolicy_a;
			m_objThis.mode({ divideByZero: strPolicy_a !== 'zero' || m_objMode.divideByZero });
			varResult = m_objThis;
		}
		else
		{
			doNothing();
		}

		return varResult;
	};

	// runs a registered calculation: the registry entry gets this matrix, the argument and the parameters;
	// pass null for whichever a calculation does not take
	// pass null for whichever a calculation does not take. The callback, if given, gets the result (a JMatrix or
	// JNumber) and may return a replacement. With onPoison or onGhost 'abort' on the cells, the first such cell
	// ends the calculation: the result is the matrix as far as it was filled, with stoppedAt() set to the cell
	// and the node inside it.
	/** @param {string} strName_a @param {*} varArgument_a @param {Object} objParameters_a @param {Function=} fnAfter_a */
	this.calculate = function(strName_a, varArgument_a, objParameters_a, fnAfter_a)
	{
		var varResult = null;
		var objSavedBuilding = g_objJMatrixBuilding;
		var arrSavedIndices = g_arrJMatrixEachIndices;

		if (!g_objJMatrixCalculations.hasOwnProperty(strName_a))
		{
			throw new Error('JMatrix: no calculation named ' + strName_a);
		}

		g_objJMatrixBuilding = null;

		try
		{
			varResult = g_objJMatrixCalculations[strName_a](m_objThis, varArgument_a, objParameters_a);
		}
		catch (objError)
		{
			if (objError.objJNumberAbort === undefined)
			{
				throw objError;
			}

			varResult = (g_objJMatrixBuilding === null) ? jmatrixLike(m_objThis) : g_objJMatrixBuilding;
			varResult.stoppedAt({ arrIndices: g_arrJMatrixEachIndices, objNode: objError.objJNumberAbort });
		}

		g_objJMatrixBuilding = objSavedBuilding;
		g_arrJMatrixEachIndices = arrSavedIndices;

		return jmatrixAfter('calculate ' + strName_a, varResult, fnAfter_a);
	};

	// the cell at the indices: the JNumber itself when present, else what the absence policy says
	this.cell = function(arrIndices_a)
	{
		var strKey = indexKey(arrIndices_a);
		var objResult = null;

		if (m_arrShape !== null && !inShape(arrIndices_a))
		{
			throw new Error('JMatrix: index ' + strKey + ' outside the shape ' + m_arrShape.join('x'));
		}

		if (m_objCells.hasOwnProperty(strKey))
		{
			objResult = m_objCells[strKey];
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
		}

		return objResult;
	};

	// a deep copy: cells, shape, scale, absence and mode
	this.copy = function()
	{
		var objResult = new JMatrix();
		var strKey = '';

		objResult.shape(m_arrShape === null ? null : m_arrShape.slice(0));
		objResult.mode(m_objMode);
		objResult.scale(m_intScale);
		objResult.absence(m_strAbsence);

		for (strKey in m_objCells)
		{
			if (m_objCells.hasOwnProperty(strKey))
			{
				objResult.set(indexParse(strKey), number(m_objCells[strKey]));
			}
			else
			{
				doNothing();
			}
		}

		return objResult;
	};

	// how many cells are present
	this.count = function()
	{
		var intResult = 0;
		var strKey = '';

		for (strKey in m_objCells)
		{
			if (m_objCells.hasOwnProperty(strKey))
			{
				intResult = intResult + 1;
			}
			else
			{
				doNothing();
			}
		}

		return intResult;
	};

	// calls fnCallback_a(objJNumber, arrIndices) for every present cell, in key order
	this.each = function(fnCallback_a)
	{
		var arrKeys = m_objThis.keys();
		var intI = 0;

		for (intI = 0; intI < arrKeys.length; intI = intI + 1)
		{
			g_arrJMatrixEachIndices = arrKeys[intI];
			fnCallback_a(m_objCells[indexKey(arrKeys[intI])], arrKeys[intI]);
		}

		return m_objThis;
	};

	// is the cell present
	this.has = function(arrIndices_a)
	{
		return m_objCells.hasOwnProperty(indexKey(arrIndices_a));
	};

	// the present indices, sorted row-major
	this.keys = function()
	{
		var arrResult = [];
		var strKey = '';

		for (strKey in m_objCells)
		{
			if (m_objCells.hasOwnProperty(strKey))
			{
				arrResult.push(indexParse(strKey));
			}
			else
			{
				doNothing();
			}
		}

		arrResult.sort(function(arrA_a, arrB_a)
		{
			var intResult = 0;
			var intI = 0;

			for (intI = 0; intI < arrA_a.length && intResult === 0; intI = intI + 1)
			{
				intResult = arrA_a[intI] - arrB_a[intI];
			}

			return intResult;
		});

		return arrResult;
	};

	// loads nested arrays (a row of values is 1-D, rows of rows 2-D, and so on; every row the same length), or
	// another JMatrix (copied); nothing gives an empty map (set a shape with shape())
	this.load = function(varSource_a)
	{
		var arrShape = [];
		var objSource = null;

		function walk(varLevel_a, arrPrefix_a)
		{
			var intJ = 0;

			if (Object.prototype.toString.call(varLevel_a) === '[object Array]')
			{
				if (arrShape.length === arrPrefix_a.length)
				{
					arrShape.push(varLevel_a.length);
				}
				else if (arrShape[arrPrefix_a.length] !== varLevel_a.length)
				{
					throw new Error('JMatrix: ragged rows');
				}
				else
				{
					doNothing();
				}

				for (intJ = 0; intJ < varLevel_a.length; intJ = intJ + 1)
				{
					walk(varLevel_a[intJ], arrPrefix_a.concat([intJ]));
				}
			}
			else
			{
				m_objCells[indexKey(arrPrefix_a)] = number(varLevel_a);
			}
		}

		if (varSource_a instanceof JMatrix)
		{
			objSource = varSource_a.copy();
			m_objCells = {};
			m_objThis.shape(objSource.shape());
			m_objThis.mode(objSource.modes());
			m_objThis.scale(objSource.scale());
			m_objThis.absence(objSource.absence());
			objSource.each(function(objCell_a, arrIndices_a)
			{
				m_objCells[indexKey(arrIndices_a)] = objCell_a;
			});
		}
		else if (Object.prototype.toString.call(varSource_a) === '[object Array]')
		{
			m_objCells = {};
			walk(varSource_a, []);
			m_arrShape = arrShape;
		}
		else if (varSource_a === undefined)
		{
			m_objCells = {};
			m_arrShape = null;
		}
		else
		{
			throw new Error('JMatrix: load needs nested arrays or a JMatrix');
		}

		return m_objThis;
	};

	// the JNumber mode for the cells; with no argument, reads it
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
						throw new Error('JMatrix: ' + strKey + ' must be carry, stop or abort');
					}
				}
				else if (!m_objMode.hasOwnProperty(strKey) || typeof objMode_a[strKey] !== 'boolean')
				{
					throw new Error('JMatrix: unknown mode ' + strKey);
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

		for (strKey in m_objCells)
		{
			if (m_objCells.hasOwnProperty(strKey))
			{
				m_objCells[strKey].mode(m_objMode);
			}
			else
			{
				doNothing();
			}
		}

		return m_objThis;
	};

	this.modes = function()
	{
		return { divideByZero: m_objMode.divideByZero, infinitesimal: m_objMode.infinitesimal, negativePrimes: m_objMode.negativePrimes, onPoison: m_objMode.onPoison, onGhost: m_objMode.onGhost };
	};

	// removes a cell
	// the proof document: with no arguments, the matrix's own invariants checked cell by cell (every cell of the
	// shape present or read by the absence policy, every cell real or marked, the scale whole and positive)
	// with each cell's own document as a part; with a calculation's name, argument and parameters, that
	// calculation's axioms from g_objJMatrixAxioms checked node by node against the actual matrices, before it
	// runs. A calculation with no axioms declared is listed as an assumption. No cell is computed.
	/** @param {string=} strName_a @param {*=} varArgument_a @param {Object=} objParameters_a */
	this.proof = function(strName_a, varArgument_a, objParameters_a)
	{
		var objDocument = null;
		var arrIndices = null;
		var intI = 0;

		if (strName_a === undefined)
		{
			objDocument = new JProof('a JMatrix of ' + m_objThis.count() + ' cells' + ((m_arrShape === null) ? ' (a map)' : ' in shape ' + m_arrShape.join('x')), null, m_objThis.modes());
			objDocument.check('scale', 'the scale is a whole number of at least 1', function()
			{
				return typeof m_intScale === 'number' && m_intScale % 1 === 0 && m_intScale >= 1;
			});
			arrIndices = (m_arrShape === null) ? m_objThis.keys() : m_objThis.traverse('all', null);

			for (intI = 0; intI < arrIndices.length; intI = intI + 1)
			{
				objDocument.check('cell ' + arrIndices[intI].join(','), 'present, or absent and read by the absence policy; a JNumber, real or marked', jmatrixCellCheck(m_objThis, arrIndices[intI]));
				objDocument.arrParts.push({ strName: 'cell ' + arrIndices[intI].join(','), objProof: m_objThis.cell(arrIndices[intI]).proof() });
			}
		}
		else
		{
			objDocument = new JProof('the calculation ' + strName_a + ' on a JMatrix of ' + m_objThis.count() + ' cells', null, m_objThis.modes());

			if (!g_objJMatrixCalculations.hasOwnProperty(strName_a))
			{
				throw new Error('JMatrix: no calculation named ' + strName_a);
			}

			if (g_objJMatrixAxioms.hasOwnProperty(strName_a))
			{
				g_objJMatrixAxioms[strName_a](m_objThis, varArgument_a, objParameters_a, objDocument);
			}
			else
			{
				objDocument.arrAssumptions.push('the calculation ' + strName_a + ' declares no axioms');
			}
		}

		return objDocument;
	};

	this.remove = function(arrIndices_a)
	{
		delete m_objCells[indexKey(arrIndices_a)];

		return m_objThis;
	};

	// the scale: a cell stands for cell / scale. With no argument, reads it.
	this.scale = function(intScale_a)
	{
		var varResult = m_intScale;

		if (intScale_a !== undefined)
		{
			if (typeof intScale_a !== 'number' || intScale_a % 1 !== 0 || intScale_a < 1)
			{
				throw new Error('JMatrix: scale must be a positive integer');
			}

			m_intScale = intScale_a;
			varResult = m_objThis;
		}
		else
		{
			doNothing();
		}

		return varResult;
	};

	// sets a cell; the value is anything jnumber() takes
	this.set = function(arrIndices_a, varValue_a)
	{
		if (m_arrShape !== null && !inShape(arrIndices_a))
		{
			throw new Error('JMatrix: index ' + indexKey(arrIndices_a) + ' outside the shape ' + m_arrShape.join('x'));
		}

		m_objCells[indexKey(arrIndices_a)] = number(varValue_a);

		return m_objThis;
	};

	// the shape as an array, null for a map. With an argument, sets it (null makes a map); present cells
	// outside a new shape are an error.
	this.shape = function(arrShape_a)
	{
		var varResult = (m_arrShape === null) ? null : m_arrShape.slice(0);
		var arrKeys = null;
		var intI = 0;

		if (arrShape_a !== undefined)
		{
			m_arrShape = (arrShape_a === null) ? null : arrShape_a.slice(0);
			arrKeys = m_objThis.keys();

			for (intI = 0; intI < arrKeys.length; intI = intI + 1)
			{
				if (!inShape(arrKeys[intI]))
				{
					throw new Error('JMatrix: cell ' + indexKey(arrKeys[intI]) + ' outside the shape');
				}
				else
				{
					doNothing();
				}
			}

			varResult = m_objThis;
		}
		else
		{
			doNothing();
		}

		return varResult;
	};

	// the cells as nested arrays by shape (a map gives an object keyed 'i,j'), each cell as result(form)
	// of its JNumber, the form a g_objJNumberForm value or name; the form 'scaled' prints a scaled cell as a
	// decimal fraction
	// where the last calculate() aborted: { arrIndices: the cell being computed (null when not inside an each),
	// objNode: the JNumber record of the node }, or null. With an argument, sets it. For JMatrix's own use.
	this.stoppedAt = function(objStoppedAt_a)
	{
		var varResult = m_objStoppedAt;

		if (objStoppedAt_a !== undefined)
		{
			m_objStoppedAt = objStoppedAt_a;
			varResult = m_objThis;
		}
		else
		{
			doNothing();
		}

		return varResult;
	};

	this.toArray = function(varForm_a)
	{
		var varResult = null;
		var arrKeys = m_objThis.keys();
		var intI = 0;

		if (typeof varForm_a === 'string' && varForm_a !== 'scaled')
		{
			if (!g_objJNumberForm.hasOwnProperty(varForm_a))
			{
				throw new Error('JMatrix: unknown form ' + varForm_a);
			}

			varForm_a = g_objJNumberForm[varForm_a];
		}
		else
		{
			doNothing();
		}

		function cellOut(objCell_a)
		{
			var varOut = null;
			var strDigits = '';
			var strWhole = '';
			var strFraction = '';
			var intWidth = String(m_intScale).length - 1;
			var blnNegative = false;

			if (varForm_a === 'scaled')
			{
				if (objCell_a.isUndefined())
				{
					varOut = objCell_a.toString();
				}
				else if (m_intScale === 1)
				{
					varOut = objCell_a.toString();
				}
				else
				{
					if (String(m_intScale) !== '1' + new Array(intWidth + 1).join('0'))
					{
						throw new Error('JMatrix: scaled output needs a power-of-ten scale');
					}

					blnNegative = objCell_a.sign() < 0;
					strDigits = jnumber(objCell_a).abs().toString();

					while (strDigits.length <= intWidth)
					{
						strDigits = '0' + strDigits;
					}

					strWhole = strDigits.substring(0, strDigits.length - intWidth);
					strFraction = strDigits.substring(strDigits.length - intWidth).replace(/0+$/, '');
					varOut = (blnNegative ? '-' : '') + strWhole + (strFraction === '' ? '' : '.' + strFraction);
				}
			}
			else
			{
				varOut = objCell_a.result(varForm_a);
			}

			return varOut;
		}

		function build(arrPrefix_a)
		{
			var arrOut = [];
			var intJ = 0;

			if (arrPrefix_a.length === m_arrShape.length)
			{
				arrOut = cellOut(m_objThis.cell(arrPrefix_a));
			}
			else
			{
				for (intJ = 0; intJ < m_arrShape[arrPrefix_a.length]; intJ = intJ + 1)
				{
					arrOut.push(build(arrPrefix_a.concat([intJ])));
				}
			}

			return arrOut;
		}

		if (m_arrShape === null)
		{
			varResult = {};

			for (intI = 0; intI < arrKeys.length; intI = intI + 1)
			{
				varResult[indexKey(arrKeys[intI])] = cellOut(m_objCells[indexKey(arrKeys[intI])]);
			}
		}
		else
		{
			varResult = build([]);
		}

		return varResult;
	};

	this.toString = function()
	{
		return JSON.stringify(m_objThis.toArray('scaled'));
	};

	// the index tuples a registered traversal visits
	/** @param {string} strName_a @param {Object} objParameters_a @param {Function=} fnAfter_a */
	this.traverse = function(strName_a, objParameters_a, fnAfter_a)
	{
		if (!g_objJMatrixTraversals.hasOwnProperty(strName_a))
		{
			throw new Error('JMatrix: no traversal named ' + strName_a);
		}

		return jmatrixAfter('traverse ' + strName_a, g_objJMatrixTraversals[strName_a](m_objThis, objParameters_a), fnAfter_a);
	};

	// proof(...).verify() with the same arguments
	/** @param {string=} strName_a @param {*=} varArgument_a @param {Object=} objParameters_a */
	this.verify = function(strName_a, varArgument_a, objParameters_a)
	{
		return m_objThis.proof(strName_a, varArgument_a, objParameters_a).verify();
	};

	// the cells a traversal visits, as a 1-D JMatrix in visiting order
	/** @param {string} strName_a @param {Object} objParameters_a @param {Function=} fnAfter_a */
	this.walk = function(strName_a, objParameters_a, fnAfter_a)
	{
		var arrIndices = m_objThis.traverse(strName_a, objParameters_a);
		var objResult = new JMatrix();
		var intI = 0;

		objResult.shape([arrIndices.length]);
		objResult.mode(m_objMode);
		objResult.scale(m_intScale);
		objResult.absence(m_strAbsence);

		for (intI = 0; intI < arrIndices.length; intI = intI + 1)
		{
			objResult.set([intI], m_objThis.cell(arrIndices[intI]));
		}

		return jmatrixAfter('walk ' + strName_a, objResult, fnAfter_a);
	};
}

// a JMatrix from nested arrays (rows), from a shape with no cells, or from another JMatrix
function jmatrix(varSource_a)
{
	return new JMatrix().load(varSource_a);
}

// fires a callback with a result; what it returns, if anything, replaces the result
function jmatrixAfter(strWhat_a, varResult_a, fnAfter_a)
{
	var varResult = varResult_a;
	var varReturned = null;

	if (fnAfter_a !== undefined)
	{
		if (typeof fnAfter_a !== 'function')
		{
			throw new Error('JMatrix: ' + strWhat_a + ' callback must be a function');
		}

		varReturned = fnAfter_a(varResult_a, { strWhat: strWhat_a });

		if (varReturned !== undefined)
		{
			varResult = varReturned;
		}
		else
		{
			doNothingCalculation();
		}
	}
	else
	{
		doNothingCalculation();
	}

	return varResult;
}

// a check that a row of a matrix sums to its scale
function jmatrixAxiomRowSums(objMatrix_a, intRow_a)
{
	return function()
	{
		var objSum = objMatrix_a.walk('row', { row: intRow_a }).calculate('sum', null, null);

		return !objSum.isUndefined() && objSum.equal(objMatrix_a.scale());
	};
}

// the check that two matrices have the same shape (or are both maps)
function jmatrixAxiomSameShape(objA_a, objB_a, objProof_a)
{
	objProof_a.check('same shape', 'the argument has this matrix\'s shape', function()
	{
		var arrA = objA_a.shape();
		var arrB = objB_a.shape();

		return (arrA === null && arrB === null) || (arrA !== null && arrB !== null && arrA.join('x') === arrB.join('x'));
	});
}

// the Bareiss elimination of a square matrix: { objDeterminant, intN }, exact, no division leaves the integers
function jmatrixBareiss(objMatrix_a)
{
	var arrShape = objMatrix_a.shape();
	var arrRows = [];
	var objPrevious = jnumber(1);
	var objDeterminant = null;
	var intSign = 1;
	var intN = 0;
	var intK = 0;
	var intI = 0;
	var intJ = 0;
	var intPivot = -1;
	var arrSwap = null;

	if (arrShape === null || arrShape.length !== 2 || arrShape[0] !== arrShape[1])
	{
		throw new Error('JMatrix: a square matrix is needed');
	}

	intN = arrShape[0];

	for (intI = 0; intI < intN; intI = intI + 1)
	{
		arrRows.push([]);

		for (intJ = 0; intJ < intN; intJ = intJ + 1)
		{
			arrRows[intI].push(jnumber(objMatrix_a.cell([intI, intJ])));
		}
	}

	for (intK = 0; intK < intN - 1 && intSign !== 0; intK = intK + 1)
	{
		intPivot = -1;

		for (intI = intK; intI < intN && intPivot < 0; intI = intI + 1)
		{
			if (!arrRows[intI][intK].isZero())
			{
				intPivot = intI;
			}
			else
			{
				doNothingCalculation();
			}
		}

		if (intPivot < 0)
		{
			intSign = 0;
		}
		else
		{
			if (intPivot !== intK)
			{
				arrSwap = arrRows[intK];
				arrRows[intK] = arrRows[intPivot];
				arrRows[intPivot] = arrSwap;
				intSign = -intSign;
			}
			else
			{
				doNothingCalculation();
			}

			for (intI = intK + 1; intI < intN; intI = intI + 1)
			{
				for (intJ = intK + 1; intJ < intN; intJ = intJ + 1)
				{
					arrRows[intI][intJ] = jnumber(arrRows[intI][intJ]).multiply(arrRows[intK][intK]).subtract(jnumber(arrRows[intI][intK]).multiply(arrRows[intK][intJ])).divide(objPrevious).result();
				}
			}

			objPrevious = arrRows[intK][intK];
		}
	}

	objDeterminant = (intSign === 0 || intN === 0) ? jnumber((intN === 0) ? 1 : 0) : jnumber(arrRows[intN - 1][intN - 1]).multiply(intSign).result();

	return { objDeterminant: objDeterminant, intN: intN };
}

// a cell-by-cell operation over the union of present cells; a missing cell reads by its matrix's absence policy.
// For multiply the argument's scale is divided out (a scaled times a scaled stays at one scale).
// a check that a cell is a JNumber holding a real or marked value, present or supplied by the absence policy
function jmatrixCellCheck(objMatrix_a, arrIndices_a)
{
	return function()
	{
		var blnResult = false;
		var objCell = null;

		try
		{
			objCell = objMatrix_a.cell(arrIndices_a);
			blnResult = objCell !== null && typeof objCell.valueObject === 'function' && (objCell.valueObject().strState === 'real' || objCell.isUndefined());
		}
		catch (objError)
		{
			blnResult = false;
		}

		return blnResult;
	};
}

function jmatrixElementwise(objA_a, objB_a, strOp_a)
{
	var objResult = jmatrixLike(objA_a);
	var objSeen = {};
	var arrKeys = objA_a.keys().concat(objB_a.keys());
	var intI = 0;
	var strKey = '';
	var objValue = null;
	var arrShapeA = objA_a.shape();
	var arrShapeB = objB_a.shape();

	if ((arrShapeA === null) !== (arrShapeB === null) || (arrShapeA !== null && arrShapeA.join('x') !== arrShapeB.join('x')))
	{
		throw new Error('JMatrix: ' + strOp_a + ' needs matching shapes');
	}

	for (intI = 0; intI < arrKeys.length; intI = intI + 1)
	{
		strKey = arrKeys[intI].join(',');

		if (!objSeen.hasOwnProperty(strKey))
		{
			objSeen[strKey] = true;
			g_arrJMatrixEachIndices = arrKeys[intI];
			objValue = jnumber(objA_a.cell(arrKeys[intI])).mode(objA_a.modes())[strOp_a](objB_a.cell(arrKeys[intI]));

			if (strOp_a === 'multiply' && objB_a.scale() !== 1)
			{
				objValue = objValue.divide(objB_a.scale());
			}
			else
			{
				doNothingCalculation();
			}

			objResult.set(arrKeys[intI], objValue.result());
		}
		else
		{
			doNothingCalculation();
		}
	}

	return objResult;
}

// the largest (intSign_a = 1) or smallest (-1) cell over the shape; a poison wins outright, a ghost is skipped
function jmatrixExtreme(objMatrix_a, intSign_a)
{
	var objResult = null;
	var arrIndices = objMatrix_a.traverse('all', null);
	var objCell = null;
	var intI = 0;
	var blnPoisoned = false;

	for (intI = 0; intI < arrIndices.length && !blnPoisoned; intI = intI + 1)
	{
		objCell = objMatrix_a.cell(arrIndices[intI]);

		if (objCell.isUndefined())
		{
			if (objCell.toString() === '#')
			{
				objResult = jnumber(objCell);
				blnPoisoned = true;
			}
			else
			{
				doNothingCalculation();
			}
		}
		else if (objResult === null || objCell.compare(objResult) * intSign_a > 0)
		{
			objResult = jnumber(objCell);
		}
		else
		{
			doNothingCalculation();
		}
	}

	return objResult;
}

// arctan(1 / n) at unit W: W/n - W/(3 n^3) + W/(5 n^5) ...
function jmatrixFixedArctanInverse(intN_a, objW_a)
{
	var objPower = jnumber(objW_a).divide(intN_a).result();
	var objSum = jnumber(objPower);
	var objTerm = jnumber(objPower);
	var intSquare = intN_a * intN_a;
	var intK = 1;
	var intSign = 1;

	while (!objTerm.isZero())
	{
		intK = intK + 2;
		intSign = -intSign;
		objPower = jnumber(objPower).divide(intSquare).result();
		objTerm = jnumber(objPower).divide(intK).result();
		objSum = jnumber(objSum).add(jnumber(objTerm).multiply(intSign)).result();
	}

	return objSum;
}

// x / d as a fixed-point value at unit W: round(x * W / d)
function jmatrixFixedArgument(objX_a, objDenominator_a, objW_a)
{
	if (objDenominator_a.isZero())
	{
		throw new Error('JMatrix: a function of x / 0');
	}

	return jmatrixFixedRound(jnumber(objX_a).multiply(objW_a).result(), objDenominator_a);
}

// 2 artanh(t) summed as t + t^3/3 + t^5/5 ... for a fixed-point t at unit W with |t| < W
function jmatrixFixedArtanh(objT_a, objW_a)
{
	var objSquare = jnumber(objT_a).multiply(objT_a).result();
	var objWW = jnumber(objW_a).multiply(objW_a).result();
	var objPower = jnumber(objT_a);
	var objSum = jnumber(objT_a);
	var objTerm = jnumber(objT_a);
	var intN = 1;

	while (!objTerm.isZero())
	{
		intN = intN + 2;
		objPower = jnumber(objPower).multiply(objSquare).divide(objWW).result();
		objTerm = jnumber(objPower).divide(intN).result();
		objSum = jnumber(objSum).add(objTerm).result();
	}

	return objSum;
}

// cos of a fixed-point argument at unit W, by the series after reduction into [-pi, pi]
function jmatrixFixedCos(objX_a, objW_a)
{
	var objR = jmatrixFixedReduce(objX_a, objW_a);
	var objSquare = jnumber(objR).multiply(objR).result();
	var objWW = jnumber(objW_a).multiply(objW_a).result();
	var objTerm = jnumber(objW_a);
	var objSum = jnumber(objW_a);
	var intK = 0;

	while (!objTerm.isZero())
	{
		intK = intK + 2;
		objTerm = jnumber(objTerm).multiply(objSquare).divide(jnumber(objWW).multiply((intK - 1) * intK)).result().negate();
		objSum = jnumber(objSum).add(objTerm).result();
	}

	return objSum;
}

// exp of a fixed-point argument at unit W: the series on x / 2^k with |x / 2^k| < W / 2, squared k times at a
// precision raised by k bits and two digits to cover the squarings
function jmatrixFixedExp(objX_a, objW_a)
{
	var intK = 0;
	var objHalf = jnumber(objW_a).divide(2).result();
	var objAbs = jnumber(objX_a).abs();
	var objLift = null;
	var objWide = null;
	var objR = null;
	var objTerm = null;
	var objSum = null;
	var intN = 0;
	var intI = 0;

	while (objAbs.compare(objHalf) >= 0)
	{
		intK = intK + 1;
		objAbs = jnumber(objAbs).divide(2).result();
	}

	objLift = jnumber(jmatrixFixedPower(2, intK)).multiply(100).result();
	objWide = jnumber(objW_a).multiply(objLift).result();
	// x / 2^k at the wide unit: x * lift / 2^k = x * 100
	objR = jnumber(objX_a).multiply(100).result();
	objTerm = jnumber(objWide);
	objSum = jnumber(objWide);

	while (!objTerm.isZero())
	{
		intN = intN + 1;
		objTerm = jnumber(objTerm).multiply(objR).divide(jnumber(objWide).multiply(intN)).result();
		objSum = jnumber(objSum).add(objTerm).result();
	}

	for (intI = 0; intI < intK; intI = intI + 1)
	{
		objSum = jnumber(objSum).multiply(objSum).divide(objWide).result();
	}

	return jmatrixFixedRound(objSum, objLift);
}

// ln of a positive fixed-point argument at unit W: k ln 2 + 2 artanh((m - W) / (m + W)) with m = x / 2^k in [W, 2W)
function jmatrixFixedLog(objX_a, objW_a)
{
	var intK = 0;
	var objM = jnumber(objX_a);
	var objTwoW = jnumber(objW_a).multiply(2).result();
	var objResult = null;

	if (objM.sign() <= 0)
	{
		throw new Error('JMatrix: log of a value that is not positive');
	}

	while (objM.compare(objTwoW) >= 0)
	{
		intK = intK + 1;
		objM = jnumber(objM).divide(2).result();
	}

	while (objM.compare(objW_a) < 0)
	{
		intK = intK - 1;
		objM = jnumber(objM).multiply(2).result();
	}

	objResult = jmatrixFixedArtanh(jmatrixFixedRound(jnumber(objM).subtract(objW_a).multiply(objW_a).result(), jnumber(objM).add(objW_a).result()), objW_a);
	objResult = jnumber(objResult).multiply(2).result();

	if (intK !== 0)
	{
		objResult = jnumber(objResult).add(jnumber(jmatrixFixedArtanh(jmatrixFixedRound(objW_a, jnumber(3)), objW_a)).multiply(2 * intK)).result();
	}
	else
	{
		doNothingCalculation();
	}

	return objResult;
}

// pi at unit W by Machin: 16 arctan(1/5) - 4 arctan(1/239)
function jmatrixFixedPi(objW_a)
{
	return jnumber(jmatrixFixedArctanInverse(5, objW_a)).multiply(16).subtract(jnumber(jmatrixFixedArctanInverse(239, objW_a)).multiply(4)).result();
}

// base^n as a JNumber
function jmatrixFixedPower(intBase_a, intN_a)
{
	var objResult = jnumber(1);
	var intI = 0;

	for (intI = 0; intI < intN_a; intI = intI + 1)
	{
		objResult = jnumber(objResult).multiply(intBase_a).result();
	}

	return objResult;
}

// a fixed-point angle reduced into [-pi W, pi W]
function jmatrixFixedReduce(objX_a, objW_a)
{
	var objPi = jmatrixFixedPi(objW_a);
	var objTwoPi = jnumber(objPi).multiply(2).result();
	var objR = jnumber(objX_a).remainder(objTwoPi).result();

	if (objR.compare(objPi) > 0)
	{
		objR = jnumber(objR).subtract(objTwoPi).result();
	}
	else if (objR.compare(jnumber(objPi).negate()) < 0)
	{
		objR = jnumber(objR).add(objTwoPi).result();
	}
	else
	{
		doNothingCalculation();
	}

	return objR;
}

// round(a / b) for b > 0, halves away from zero
function jmatrixFixedRound(objA_a, objB_a)
{
	var objAbs = jnumber(objA_a).abs();
	var objResult = jnumber(objAbs).multiply(2).add(objB_a).divide(jnumber(objB_a).multiply(2)).result();

	if (objA_a.sign() < 0)
	{
		objResult = objResult.negate();
	}
	else
	{
		doNothingCalculation();
	}

	return objResult;
}

// sin of a fixed-point argument at unit W, by the series after reduction into [-pi, pi]
function jmatrixFixedSin(objX_a, objW_a)
{
	var objR = jmatrixFixedReduce(objX_a, objW_a);
	var objSquare = jnumber(objR).multiply(objR).result();
	var objWW = jnumber(objW_a).multiply(objW_a).result();
	var objTerm = jnumber(objR);
	var objSum = jnumber(objR);
	var intK = 1;

	while (!objTerm.isZero())
	{
		intK = intK + 2;
		objTerm = jnumber(objTerm).multiply(objSquare).divide(jnumber(objWW).multiply((intK - 1) * intK)).result().negate();
		objSum = jnumber(objSum).add(objTerm).result();
	}

	return objSum;
}

// the working unit: scale * 10^guard
function jmatrixFixedUnit(objScale_a, intGuard_a)
{
	if (objScale_a.sign() <= 0 || intGuard_a % 1 !== 0 || intGuard_a < 0)
	{
		throw new Error('JMatrix: a function needs a positive scale and a whole number of guard digits');
	}

	return jnumber(objScale_a).multiply(jmatrixFixedPower(10, intGuard_a)).result();
}

// an exact function of a fraction: round(f(x / d) * scale) by a named entry of g_objJMatrixFunctions, in
// JNumber arithmetic with intGuard_a guard digits (15 if not given)
function jmatrixFunction(strName_a, varX_a, varDenominator_a, varScale_a, intGuard_a)
{
	if (!g_objJMatrixFunctions.hasOwnProperty(strName_a))
	{
		throw new Error('JMatrix: no function named ' + strName_a);
	}

	return g_objJMatrixFunctions[strName_a](jnumber(varX_a), jnumber(varDenominator_a), jnumber(varScale_a), (intGuard_a === undefined) ? 15 : intGuard_a);
}

// the harmonic numbers' numerators or denominators in lowest terms
function jmatrixHarmonic(intCount_a, blnNumerators_a)
{
	var arrCells = [];
	var objNumerator = jnumber(0);
	var objDenominator = jnumber(1);
	var objG = null;
	var intI = 0;

	for (intI = 1; intI <= intCount_a; intI = intI + 1)
	{
		objNumerator = jnumber(objNumerator).multiply(intI).add(objDenominator).result();
		objDenominator = jnumber(objDenominator).multiply(intI).result();
		objG = jnumber(objNumerator).gcd(objDenominator);
		objNumerator = jnumber(objNumerator).divide(objG).result();
		objDenominator = jnumber(objDenominator).divide(objG).result();
		arrCells.push(blnNumerators_a ? jnumber(objNumerator) : jnumber(objDenominator));
	}

	return jmatrix(arrCells);
}

// an empty matrix with the shape, scale, mode and absence of another
// an empty matrix of the same shape, mode, scale and absence policy; registered as the one being built so an
// abort can hand it back as far as it got
function jmatrixLike(objMatrix_a)
{
	var objResult = new JMatrix();

	objResult.shape(objMatrix_a.shape());
	objResult.mode(objMatrix_a.modes());
	objResult.scale(objMatrix_a.scale());
	objResult.absence(objMatrix_a.absence());
	g_objJMatrixBuilding = objResult;

	return objResult;
}

// the minor of a 2-D matrix with a row and a column removed
function jmatrixMinor(objMatrix_a, intRow_a, intColumn_a)
{
	var arrShape = objMatrix_a.shape();
	var objResult = new JMatrix();
	var intI = 0;
	var intJ = 0;

	objResult.shape([arrShape[0] - 1, arrShape[1] - 1]);
	objResult.mode(objMatrix_a.modes());
	objResult.scale(objMatrix_a.scale());

	for (intI = 0; intI < arrShape[0]; intI = intI + 1)
	{
		for (intJ = 0; intJ < arrShape[1]; intJ = intJ + 1)
		{
			if (intI !== intRow_a && intJ !== intColumn_a)
			{
				objResult.set([(intI < intRow_a) ? intI : intI - 1, (intJ < intColumn_a) ? intJ : intJ - 1], jnumber(objMatrix_a.cell([intI, intJ])));
			}
			else
			{
				doNothingCalculation();
			}
		}
	}

	return objResult;
}

// throws unless the matrix is 1-D
function jmatrixNeedOneD(objMatrix_a, strWhat_a)
{
	if (objMatrix_a.shape() === null || objMatrix_a.shape().length !== 1)
	{
		throw new Error('JMatrix: ' + strWhat_a + ' needs a 1-D matrix');
	}
}

// a set as a matrix: a registered creator from g_objJMatrixSets with its parameters
function jmatrixSet(strName_a, objParameters_a, fnAfter_a)
{
	if (!g_objJMatrixSets.hasOwnProperty(strName_a))
	{
		throw new Error('JMatrix: no set named ' + strName_a);
	}

	return jmatrixAfter('set ' + strName_a, g_objJMatrixSets[strName_a](objParameters_a), fnAfter_a);
}

// a 1-D matrix of the cells, carrying the mode, scale and absence of the source
function jmatrixSetFrom(arrCells_a, objMatrix_a)
{
	var objResult = jmatrix(arrCells_a);

	objResult.mode(objMatrix_a.modes());
	objResult.scale(objMatrix_a.scale());
	objResult.absence(objMatrix_a.absence());

	return objResult;
}

// the cells ascending by compare
function jmatrixSorted(arrCells_a)
{
	return arrCells_a.slice().sort(function(objA_a, objB_a)
	{
		return objA_a.compare(objB_a);
	});
}
if (typeof module !== 'undefined')
{
	module.exports = { JMatrix: JMatrix, jmatrix: jmatrix, jmatrixSet: jmatrixSet, g_objJMatrixCalculations: g_objJMatrixCalculations, g_objJMatrixTraversals: g_objJMatrixTraversals, g_objJMatrixSets: g_objJMatrixSets, g_objJMatrixFunctions: g_objJMatrixFunctions, jmatrixFunction: jmatrixFunction, g_objJMatrixAxioms: g_objJMatrixAxioms };
}
