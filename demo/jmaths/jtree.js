// JTree: a data tree for probability analysis. Values go in one at a time; the tree is built by the data and
// read at any resolution afterwards. The one placement rule: a value equal to a node raises that node's count;
// otherwise it lands in the gap between its two neighbours and becomes a child of the nearer one - under the
// left neighbour's right branch or the right neighbour's left branch - and when equidistant it takes the left
// neighbour's right branch (left-loaded). Whatever that branch held moves under the new node, so the in-order
// walk stays sorted. Nothing is stored but values, counts and the branches; every weight, gap, height, density,
// probability and distribution is read from them. Reads are entries of g_objJTreeReads, fn(objTree_a,
// objParameters_a) -> JMatrix, JNumber or object, so a new way of reading the tree is an assignment.
// A value may be a tuple (an array): the first element lands in this tree and the rest descend into the node's
// own tree of what follows, which is how a context tree for next-value prediction is held. A poison (#) or a
// ghost (#') is taken as an observation that failed or half-failed: it keeps its position - a node beside the
// ordered tree, with a count and its own tree of what follows - and stays in every total, because an unknown
// outcome is still part of the probability. The order reads see real values only.
// Copyright Cyborg Unicorn Pty Ltd
//
// Needs jnumber.js and jmatrix.js.

var g_objJTreeReads = {};

var jnumber;
var jmatrix;
var jmatrixFunction;
var JProof;

if (typeof jnumber === 'undefined' && typeof require !== 'undefined')
{
	jnumber = require('./jnumber.js').jnumber;
	JProof = require('./jnumber.js').JProof;
	jmatrix = require('./jmatrix.js').jmatrix;
	jmatrixFunction = require('./jmatrix.js').jmatrixFunction;
}

function doNothingTree()
{
}

// the values grouped by an increment: { width } puts every value in the bucket (k - 1) * width < v <= k * width,
// a boundary value belonging to the bucket on its left. Rows [lower, upper, count] for the buckets that hold
// anything, in order. Reading at tenths, hundredths or thousandths of the scale is this read with that width;
// the increment is chosen at read time and the data is untouched.
g_objJTreeReads.bucket = function(objTree_a, objParameters_a)
{
	var arrWalk = objTree_a.walk();
	var objWidth = jnumber(objParameters_a.width);
	var arrRows = [];
	var objK = null;
	var objLast = null;
	var objCount = jnumber(0);
	var intI = 0;

	if (objWidth.sign() <= 0)
	{
		throw new Error('JTree: bucket needs a positive width');
	}

	for (intI = 0; intI < arrWalk.length; intI = intI + 1)
	{
		objK = jtreeCeilingDivide(arrWalk[intI].objValue, objWidth);

		if (objLast !== null && !objK.equal(objLast))
		{
			arrRows.push([jnumber(objLast).subtract(1).multiply(objWidth).result(), jnumber(objLast).multiply(objWidth).result(), objCount]);
			objCount = jnumber(0);
		}
		else
		{
			doNothingTree();
		}

		objCount = jnumber(objCount).add(arrWalk[intI].objCount).result();
		objLast = objK;
	}

	if (objLast !== null)
	{
		arrRows.push([jnumber(objLast).subtract(1).multiply(objWidth).result(), jnumber(objLast).multiply(objWidth).result(), objCount]);
	}
	else
	{
		doNothingTree();
	}

	return jmatrix(arrRows);
};

// the single-linkage hierarchy of the distinct values: one row per merge, [left group, right group, height,
// population], groups 0..n-1 being the values in order and n, n+1, ... the merges in the order made. Merges go
// from the smallest gap up; equal gaps merge leftmost first. This is the dendrogram the tree's gaps imply; it
// is derived, not the tree's own branch shape, because heights along a branch need not be monotone.
g_objJTreeReads.dendrogram = function(objTree_a, objParameters_a)
{
	var arrWalk = objTree_a.walk();
	var arrGroups = [];
	var arrRows = [];
	var arrOrder = [];
	var intI = 0;
	var intGap = 0;
	var intNext = arrWalk.length;
	var arrGapValues = [];

	for (intI = 0; intI < arrWalk.length; intI = intI + 1)
	{
		arrGroups.push({ intId: intI, objCount: jnumber(arrWalk[intI].objCount) });
	}

	for (intI = 0; intI + 1 < arrWalk.length; intI = intI + 1)
	{
		arrGapValues.push(jnumber(arrWalk[intI + 1].objValue).subtract(arrWalk[intI].objValue).result());
		arrOrder.push(intI);
	}

	arrOrder.sort(function(intA_a, intB_a)
	{
		var intCompare = arrGapValues[intA_a].compare(arrGapValues[intB_a]);

		return (intCompare !== 0) ? intCompare : intA_a - intB_a;
	});

	// each gap merges the group to its left with the group to its right; groups are tracked per position
	for (intI = 0; intI < arrOrder.length; intI = intI + 1)
	{
		intGap = arrOrder[intI];
		arrRows.push([jnumber(arrGroups[intGap].intId), jnumber(arrGroups[intGap + 1].intId), arrGapValues[intGap], jnumber(arrGroups[intGap].objCount).add(arrGroups[intGap + 1].objCount).result()]);
		jtreeMergeGroups(arrGroups, intGap, intNext, arrRows[arrRows.length - 1][3]);
		intNext = intNext + 1;
	}

	return jmatrix(arrRows);
};

// the values with their counts and twice the span each one owns (the gap to its left neighbour plus the gap to
// its right; at an edge the one gap counted twice): [value, count, span2]. count / (span2 / 2) is the density
// as an exact fraction.
g_objJTreeReads.density = function(objTree_a, objParameters_a)
{
	var arrWalk = objTree_a.walk();
	var arrRows = [];
	var objLeft = null;
	var objRight = null;
	var intI = 0;

	for (intI = 0; intI < arrWalk.length; intI = intI + 1)
	{
		objLeft = (intI > 0) ? jnumber(arrWalk[intI].objValue).subtract(arrWalk[intI - 1].objValue).result() : null;
		objRight = (intI + 1 < arrWalk.length) ? jnumber(arrWalk[intI + 1].objValue).subtract(arrWalk[intI].objValue).result() : null;

		if (objLeft === null)
		{
			objLeft = (objRight === null) ? jnumber(0) : objRight;
		}
		else
		{
			doNothingTree();
		}

		if (objRight === null)
		{
			objRight = objLeft;
		}
		else
		{
			doNothingTree();
		}

		arrRows.push([jnumber(arrWalk[intI].objValue), jnumber(arrWalk[intI].objCount), jnumber(objLeft).add(objRight).result()]);
	}

	return jmatrix(arrRows);
};

// the entropy of the distribution of the known values in nats, as round(H * scale): { scale, guard } (guard 15
// unless given). H = ln T - (1 / T) sum c ln c over the real values, T their total, every log taken exactly at
// scale * 10^guard and rounded once at the end. The failed observations are not folded in as one more outcome
// - their entropy is unknown - and their share is read from marks() beside this.
g_objJTreeReads.entropy = function(objTree_a, objParameters_a)
{
	var arrWalk = objTree_a.walk();
	var intGuard = (objParameters_a.guard !== undefined) ? objParameters_a.guard : 15;
	var objScale = jnumber(objParameters_a.scale);
	var objWide = jnumber(objScale).multiply(jtreePower(10, intGuard)).result();
	var objTotal = jnumber(0);
	var objSum = jnumber(0);
	var objResult = null;
	var intI = 0;

	for (intI = 0; intI < arrWalk.length; intI = intI + 1)
	{
		objTotal = jnumber(objTotal).add(arrWalk[intI].objCount).result();
	}

	if (objTotal.isZero())
	{
		throw new Error('JTree: entropy with no known values');
	}

	for (intI = 0; intI < arrWalk.length; intI = intI + 1)
	{
		objSum = objSum.add(jnumber(arrWalk[intI].objCount).multiply(jmatrixFunction('log', arrWalk[intI].objCount, 1, objWide, 0)));
	}

	objSum = objSum.result();
	objResult = jnumber(objTotal).multiply(jmatrixFunction('log', objTotal, 1, objWide, 0)).subtract(objSum).result();

	return jtreeRound(objResult, jnumber(objTotal).multiply(jtreePower(10, intGuard)).result());
};

// the differences between consecutive distinct values, in order: a 1-D matrix of n - 1 gaps
g_objJTreeReads.gaps = function(objTree_a, objParameters_a)
{
	var arrWalk = objTree_a.walk();
	var arrCells = [];
	var intI = 0;

	for (intI = 0; intI + 1 < arrWalk.length; intI = intI + 1)
	{
		arrCells.push(jnumber(arrWalk[intI + 1].objValue).subtract(arrWalk[intI].objValue).result());
	}

	return jmatrix(arrCells);
};

// a two-axis cut of a tree of tuples [x, y]: { widths: [wx, wy] } buckets x by wx and, within each, the y's
// under those x nodes by wy, both left-loaded as bucket is. Rows [x lower, y lower, count] for the cells that
// hold anything, x then y in order: a heat map at the increments chosen, read from the one capture.
g_objJTreeReads.grid = function(objTree_a, objParameters_a)
{
	var arrWalk = objTree_a.walk();
	var objWidthX = jnumber(objParameters_a.widths[0]);
	var objWidthY = jnumber(objParameters_a.widths[1]);
	var objColumns = {};
	var arrColumnKeys = [];
	var arrRows = [];
	var objKX = null;
	var objKY = null;
	var arrYWalk = null;
	var strKX = '';
	var strKY = '';
	var intI = 0;
	var intJ = 0;

	if (objWidthX.sign() <= 0 || objWidthY.sign() <= 0)
	{
		throw new Error('JTree: grid needs positive widths');
	}

	for (intI = 0; intI < arrWalk.length; intI = intI + 1)
	{
		objKX = jtreeCeilingDivide(arrWalk[intI].objValue, objWidthX);
		strKX = objKX.toString();

		if (!objColumns.hasOwnProperty(strKX))
		{
			objColumns[strKX] = { objK: objKX, objCells: {}, arrKeys: [] };
			arrColumnKeys.push(strKX);
		}
		else
		{
			doNothingTree();
		}

		arrYWalk = (arrWalk[intI].objNext === null) ? [] : arrWalk[intI].objNext.walk();

		for (intJ = 0; intJ < arrYWalk.length; intJ = intJ + 1)
		{
			objKY = jtreeCeilingDivide(arrYWalk[intJ].objValue, objWidthY);
			strKY = objKY.toString();

			if (!objColumns[strKX].objCells.hasOwnProperty(strKY))
			{
				objColumns[strKX].objCells[strKY] = { objK: objKY, objCount: jnumber(0) };
				objColumns[strKX].arrKeys.push(strKY);
			}
			else
			{
				doNothingTree();
			}

			objColumns[strKX].objCells[strKY].objCount = jnumber(objColumns[strKX].objCells[strKY].objCount).add(arrYWalk[intJ].objCount).result();
		}
	}

	for (intI = 0; intI < arrColumnKeys.length; intI = intI + 1)
	{
		objColumns[arrColumnKeys[intI]].arrKeys.sort(jtreeCompareKeys);

		for (intJ = 0; intJ < objColumns[arrColumnKeys[intI]].arrKeys.length; intJ = intJ + 1)
		{
			objKX = objColumns[arrColumnKeys[intI]].objK;
			objKY = objColumns[arrColumnKeys[intI]].objCells[objColumns[arrColumnKeys[intI]].arrKeys[intJ]].objK;
			arrRows.push([jnumber(objKX).subtract(1).multiply(objWidthX).result(), jnumber(objKY).subtract(1).multiply(objWidthY).result(), objColumns[arrColumnKeys[intI]].objCells[objColumns[arrColumnKeys[intI]].arrKeys[intJ]].objCount]);
		}
	}

	return jmatrix(arrRows);
};

// the groups at a tightness: { n } cuts at the n largest gaps (equal gaps: leftmost first), giving n + 1 groups,
// or every value its own group when there are fewer gaps than n - the level asked for, or the deepest the data
// reaches, whichever is lower. Rows [from, to, count], the counts rolled up to the cut.
g_objJTreeReads.level = function(objTree_a, objParameters_a)
{
	var arrWalk = objTree_a.walk();
	var arrGapValues = [];
	var arrOrder = [];
	var arrCut = [];
	var arrRows = [];
	var objCount = null;
	var intStart = 0;
	var intI = 0;

	if (objParameters_a.n % 1 !== 0 || objParameters_a.n < 0)
	{
		throw new Error('JTree: level needs a whole number of cuts');
	}

	for (intI = 0; intI + 1 < arrWalk.length; intI = intI + 1)
	{
		arrGapValues.push(jnumber(arrWalk[intI + 1].objValue).subtract(arrWalk[intI].objValue).result());
		arrOrder.push(intI);
		arrCut.push(false);
	}

	arrOrder.sort(function(intA_a, intB_a)
	{
		var intCompare = arrGapValues[intB_a].compare(arrGapValues[intA_a]);

		return (intCompare !== 0) ? intCompare : intA_a - intB_a;
	});

	for (intI = 0; intI < objParameters_a.n && intI < arrOrder.length; intI = intI + 1)
	{
		arrCut[arrOrder[intI]] = true;
	}

	objCount = jnumber(0);

	for (intI = 0; intI < arrWalk.length; intI = intI + 1)
	{
		objCount = jnumber(objCount).add(arrWalk[intI].objCount).result();

		if (intI + 1 === arrWalk.length || arrCut[intI])
		{
			arrRows.push([jnumber(arrWalk[intStart].objValue), jnumber(arrWalk[intI].objValue), objCount]);
			objCount = jnumber(0);
			intStart = intI + 1;
		}
		else
		{
			doNothingTree();
		}
	}

	return jmatrix(arrRows);
};

// the distribution of what follows a context: { context: [v1, ..., vk] }, the tuples having been added with k
// elements of context and one of outcome. Returns rows [value, count] of the outcomes seen after that context,
// a failed or half-failed outcome among them as # or #' with its count (a context may hold a mark too: what
// followed an unknown);
// a context never seen backs off by dropping its oldest element, the remaining suffix matched at the same
// depth with the dropped positions free, until something matches - at the end the outcomes after any context.
// The result carries intDepth, how many elements of the context were matched.
g_objJTreeReads.next = function(objTree_a, objParameters_a)
{
	var arrContext = objParameters_a.context.slice();
	var intLength = arrContext.length;
	var objCounts = null;
	var arrRows = [];
	var arrKeys = [];
	var objResult = null;
	var intI = 0;

	while (objCounts === null)
	{
		objCounts = {};
		jtreeCollect(objTree_a, intLength - arrContext.length, arrContext, objCounts);
		arrKeys = jtreeKeys(objCounts);

		if (arrKeys.length === 0 && arrContext.length > 0)
		{
			objCounts = null;
			arrContext.shift();
		}
		else
		{
			doNothingTree();
		}
	}

	for (intI = 0; intI < arrKeys.length; intI = intI + 1)
	{
		arrRows.push([jnumber(arrKeys[intI]).mode({ divideByZero: true }), objCounts[arrKeys[intI]]]);
	}

	objResult = jmatrix(arrRows);
	objResult.intDepth = arrContext.length;

	return objResult;
};

// the count of values in [from, to] over the total, with the failed and half-failed observations that are in
// the total but could be anywhere: [count, total, poison, ghost]. count / total is the lower bound of the
// probability and (count + poison + ghost) / total the upper; the truth is in between, and that interval is
// the honest answer when some observations failed.
g_objJTreeReads.probability = function(objTree_a, objParameters_a)
{
	var arrWalk = objTree_a.walk();
	var objFrom = jnumber(objParameters_a.from);
	var objTo = jnumber(objParameters_a.to);
	var objCount = jnumber(0);
	var intI = 0;

	for (intI = 0; intI < arrWalk.length; intI = intI + 1)
	{
		if (arrWalk[intI].objValue.compare(objFrom) >= 0 && arrWalk[intI].objValue.compare(objTo) <= 0)
		{
			objCount = jnumber(objCount).add(arrWalk[intI].objCount).result();
		}
		else
		{
			doNothingTree();
		}
	}

	return jmatrix([objCount, objTree_a.count(), objTree_a.marks().objPoison, objTree_a.marks().objGhost]);
};

// the values with counts and the ordinal of the last arrival at each: [value, count, lastOrdinal]; the first
// value added is ordinal 1. Recency weighting is a read over this.
g_objJTreeReads.recency = function(objTree_a, objParameters_a)
{
	var arrWalk = objTree_a.walk();
	var arrRows = [];
	var intI = 0;

	for (intI = 0; intI < arrWalk.length; intI = intI + 1)
	{
		arrRows.push([jnumber(arrWalk[intI].objValue), jnumber(arrWalk[intI].objCount), jnumber(arrWalk[intI].intOrdinal)]);
	}

	return jmatrix(arrRows);
};

// the values with their counts in order: rows [value, count]
g_objJTreeReads.walk = function(objTree_a, objParameters_a)
{
	return jtreeDistribution(objTree_a);
};

// a tree, with the values given (each a value or a tuple) added in order
function jtree(arrValues_a)
{
	var objResult = new JTree();
	var intI = 0;

	if (arrValues_a !== undefined)
	{
		for (intI = 0; intI < arrValues_a.length; intI = intI + 1)
		{
			objResult.add(arrValues_a[intI]);
		}
	}
	else
	{
		doNothingTree();
	}

	return objResult;
}

// ceil(a / b) for b > 0, as a JNumber
function jtreeCeilingDivide(objA_a, objB_a)
{
	var objQuotient = jnumber(objA_a).divide(objB_a).result();
	var objRemainder = jnumber(objA_a).remainder(objB_a).result();

	if (objRemainder.sign() > 0)
	{
		objQuotient = jnumber(objQuotient).add(1).result();
	}
	else
	{
		doNothingTree();
	}

	return objQuotient;
}

// gathers outcome counts into objCounts_a (value string -> JNumber) from every tuple path that has intWild_a
// free positions, then the context in order, then the outcome: the free positions come first because a context
// is the most recent values, so what was dropped is the oldest
function jtreeCollect(objTree_a, intWild_a, arrContext_a, objCounts_a)
{
	var arrWalk = objTree_a.walk();
	var objNode = null;
	var intI = 0;

	if (intWild_a > 0)
	{
		arrWalk = arrWalk.concat(jtreeMarkNodes(objTree_a));

		for (intI = 0; intI < arrWalk.length; intI = intI + 1)
		{
			if (arrWalk[intI].objNext !== null)
			{
				jtreeCollect(arrWalk[intI].objNext, intWild_a - 1, arrContext_a, objCounts_a);
			}
			else
			{
				doNothingTree();
			}
		}
	}
	else if (arrContext_a.length > 0)
	{
		objNode = objTree_a.node(jnumber(arrContext_a[0]));

		if (objNode !== null && objNode.objNext !== null)
		{
			jtreeCollect(objNode.objNext, 0, arrContext_a.slice(1), objCounts_a);
		}
		else
		{
			doNothingTree();
		}
	}
	else
	{
		for (intI = 0; intI < arrWalk.length; intI = intI + 1)
		{
			jtreeCount(objCounts_a, arrWalk[intI].objValue.toString(), arrWalk[intI].objCount);
		}

		if (!objTree_a.marks().objPoison.isZero())
		{
			jtreeCount(objCounts_a, '#', objTree_a.marks().objPoison);
		}
		else
		{
			doNothingTree();
		}

		if (!objTree_a.marks().objGhost.isZero())
		{
			jtreeCount(objCounts_a, "#'", objTree_a.marks().objGhost);
		}
		else
		{
			doNothingTree();
		}
	}
}

// the sort order of two value strings, numerically
function jtreeCompareKeys(strA_a, strB_a)
{
	return jnumber(strA_a).compare(jnumber(strB_a));
}

// adds a count to a key of a count map
function jtreeCount(objCounts_a, strKey_a, objCount_a)
{
	objCounts_a[strKey_a] = objCounts_a.hasOwnProperty(strKey_a) ? jnumber(objCounts_a[strKey_a]).add(objCount_a).result() : jnumber(objCount_a);
}

// a check that a node's count is at least 1
function jtreeCountCheck(objNode_a)
{
	return function()
	{
		return objNode_a.objCount.sign() > 0 && !objNode_a.objCount.isUndefined();
	};
}

// rows [value, count] of a tree
function jtreeDistribution(objTree_a)
{
	var arrWalk = objTree_a.walk();
	var arrRows = [];
	var intI = 0;

	for (intI = 0; intI < arrWalk.length; intI = intI + 1)
	{
		arrRows.push([jnumber(arrWalk[intI].objValue), jnumber(arrWalk[intI].objCount)]);
	}

	return jmatrix(arrRows);
}

// the keys of a count map, as values in order, the marks last (# then #')
function jtreeKeys(objCounts_a)
{
	var arrKeys = [];
	var arrMarks = [];
	var strKey = '';

	for (strKey in objCounts_a)
	{
		if (objCounts_a.hasOwnProperty(strKey))
		{
			if (strKey === '#' || strKey === "#'")
			{
				arrMarks.push(strKey);
			}
			else
			{
				arrKeys.push(strKey);
			}
		}
		else
		{
			doNothingTree();
		}
	}

	arrKeys.sort(jtreeCompareKeys);
	arrMarks.sort();

	return arrKeys.concat(arrMarks);
}

// the mark nodes a tree holds, as an array
function jtreeMarkNodes(objTree_a)
{
	var arrResult = [];

	if (objTree_a.node(jnumber('#')) !== null)
	{
		arrResult.push(objTree_a.node(jnumber('#')));
	}
	else
	{
		doNothingTree();
	}

	if (objTree_a.node(jnumber("#'")) !== null)
	{
		arrResult.push(objTree_a.node(jnumber("#'")));
	}
	else
	{
		doNothingTree();
	}

	return arrResult;
}

// after the gap at intGap_a merges its two groups: every position of either group now belongs to the new one
function jtreeMergeGroups(arrGroups_a, intGap_a, intNewId_a, objCount_a)
{
	var intLeft = arrGroups_a[intGap_a].intId;
	var intRight = arrGroups_a[intGap_a + 1].intId;
	var intI = 0;

	for (intI = 0; intI < arrGroups_a.length; intI = intI + 1)
	{
		if (arrGroups_a[intI].intId === intLeft || arrGroups_a[intI].intId === intRight)
		{
			arrGroups_a[intI] = { intId: intNewId_a, objCount: objCount_a };
		}
		else
		{
			doNothingTree();
		}
	}
}

// a check that the walk's node at a position is greater than the one before it
function jtreeOrderCheck(objTree_a, intIndex_a)
{
	return function()
	{
		var arrWalk = objTree_a.walk();

		return intIndex_a === 0 || arrWalk[intIndex_a].objValue.compare(arrWalk[intIndex_a - 1].objValue) > 0;
	};
}

// a check that a value's parent is its nearest ancestor on one side: the branches are consistent with the walk
function jtreePlacedCheck(objTree_a, objValue_a)
{
	return function()
	{
		var arrAncestors = objTree_a.ancestors(objValue_a);
		var objBelow = null;
		var objAbove = null;
		var objParent = null;
		var intI = 0;
		var blnResult = false;

		if (arrAncestors.length === 0)
		{
			blnResult = true;
		}
		else
		{
			objParent = arrAncestors[arrAncestors.length - 1];

			for (intI = 0; intI < arrAncestors.length; intI = intI + 1)
			{
				if (arrAncestors[intI].compare(objValue_a) < 0 && (objBelow === null || arrAncestors[intI].compare(objBelow) > 0))
				{
					objBelow = arrAncestors[intI];
				}
				else if (arrAncestors[intI].compare(objValue_a) > 0 && (objAbove === null || arrAncestors[intI].compare(objAbove) < 0))
				{
					objAbove = arrAncestors[intI];
				}
				else
				{
					doNothingTree();
				}
			}

			blnResult = (objBelow !== null && objParent.equal(objBelow)) || (objAbove !== null && objParent.equal(objAbove));
		}

		return blnResult;
	};
}

// base^n as a JNumber
function jtreePower(intBase_a, intN_a)
{
	var objResult = jnumber(1);
	var intI = 0;

	for (intI = 0; intI < intN_a; intI = intI + 1)
	{
		objResult = jnumber(objResult).multiply(intBase_a).result();
	}

	return objResult;
}

// round(a / b) for b > 0, halves away from zero
function jtreeRound(objA_a, objB_a)
{
	var objResult = jnumber(objA_a).abs().multiply(2).add(objB_a).divide(jnumber(objB_a).multiply(2)).result();

	if (objA_a.sign() < 0)
	{
		objResult = objResult.negate();
	}
	else
	{
		doNothingTree();
	}

	return objResult;
}
/** @constructor */
function JTree()
{
	var m_objThis = this;
	var m_objRoot = null;		// node: { objValue, objCount, intOrdinal, objLeft, objRight, objNext }
	var m_objPoison = null;		// the # node, beside the order: { objValue, objCount, intOrdinal, objNext }
	var m_objGhost = null;		// the #' node, the same
	var m_objTotal = jnumber(0);	// values added (counts summed)
	var m_intNodes = 0;			// distinct values
	var m_intOrdinal = 0;		// arrivals so far

	// private

	function doNothing()
	{
	}

	// the node holding the value, or null; a mark finds its own node
	function find(objValue_a)
	{
		var objNode = m_objRoot;
		var intCompare = 0;

		if (objValue_a.isUndefined())
		{
			objNode = (objValue_a.toString() === '#') ? m_objPoison : m_objGhost;
		}
		else
		{
			while (objNode !== null && (intCompare = objValue_a.compare(objNode.objValue)) !== 0)
			{
				objNode = (intCompare < 0) ? objNode.objLeft : objNode.objRight;
			}
		}

		return objNode;
	}

	// a value, or the head of a tuple with the rest descending into the node's own tree
	function insert(varValue_a)
	{
		var objValue = null;
		var arrRest = null;
		var objNode = null;

		if (Object.prototype.toString.call(varValue_a) === '[object Array]')
		{
			if (varValue_a.length === 0)
			{
				throw new Error('JTree: an empty tuple');
			}

			objValue = jnumber(varValue_a[0]);
			arrRest = varValue_a.slice(1);
		}
		else
		{
			objValue = jnumber(varValue_a);
			arrRest = [];
		}

		m_intOrdinal = m_intOrdinal + 1;
		m_objTotal = jnumber(m_objTotal).add(1).result();
		objNode = objValue.isUndefined() ? mark(objValue) : place(objValue);

		if (arrRest.length > 0)
		{
			if (objNode.objNext === null)
			{
				objNode.objNext = new JTree();
			}
			else
			{
				doNothing();
			}

			objNode.objNext.add(arrRest);
		}
		else
		{
			doNothing();
		}
	}

	// a poison or ghost: its node beside the order, made on first arrival, its count raised
	function mark(objValue_a)
	{
		var blnPoison = objValue_a.toString() === '#';
		var objNode = blnPoison ? m_objPoison : m_objGhost;

		if (objNode === null)
		{
			objNode = { objValue: objValue_a, objCount: jnumber(0), intOrdinal: 0, objNext: null };

			if (blnPoison)
			{
				m_objPoison = objNode;
			}
			else
			{
				m_objGhost = objNode;
			}
		}
		else
		{
			doNothing();
		}

		objNode.objCount = jnumber(objNode.objCount).add(1).result();
		objNode.intOrdinal = m_intOrdinal;

		return objNode;
	}

	// the placement rule. Walks to the gap the value falls in, remembering the left neighbour (the last node
	// passed going right) and the right neighbour (the last node passed going left); one of them owns the empty
	// slot, the other is an ancestor. The nearer neighbour gets the new node on the branch facing the gap, and
	// what that branch held (the subtree the walk came through, all of it on the far side of the new value)
	// moves under the new node.
	function place(objValue_a)
	{
		var objNode = m_objRoot;
		var objLeft = null;
		var objRight = null;
		var objNew = null;
		var intCompare = 0;
		var blnFound = false;

		while (objNode !== null && !blnFound)
		{
			intCompare = objValue_a.compare(objNode.objValue);

			if (intCompare === 0)
			{
				blnFound = true;
			}
			else if (intCompare < 0)
			{
				objRight = objNode;
				objNode = objNode.objLeft;
			}
			else
			{
				objLeft = objNode;
				objNode = objNode.objRight;
			}
		}

		if (blnFound)
		{
			objNode.objCount = jnumber(objNode.objCount).add(1).result();
			objNode.intOrdinal = m_intOrdinal;
		}
		else
		{
			objNew = { objValue: objValue_a, objCount: jnumber(1), intOrdinal: m_intOrdinal, objLeft: null, objRight: null, objNext: null };
			m_intNodes = m_intNodes + 1;

			if (m_objRoot === null)
			{
				m_objRoot = objNew;
			}
			else if (objRight === null || (objLeft !== null && jnumber(objValue_a).subtract(objLeft.objValue).result().compare(jnumber(objRight.objValue).subtract(objValue_a).result()) <= 0))
			{
				// nearer the left neighbour, or equidistant: its right branch
				objNew.objRight = objLeft.objRight;
				objLeft.objRight = objNew;
			}
			else
			{
				// nearer the right neighbour: its left branch
				objNew.objLeft = objRight.objLeft;
				objRight.objLeft = objNew;
			}

			objNode = objNew;
		}

		return objNode;
	}

	function walkNode(objNode_a, arrOut_a)
	{
		if (objNode_a !== null)
		{
			walkNode(objNode_a.objLeft, arrOut_a);
			arrOut_a.push(objNode_a);
			walkNode(objNode_a.objRight, arrOut_a);
		}
		else
		{
			doNothing();
		}
	}
	// public

	// adds a value (anything jnumber() takes) or a tuple of them
	this.add = function(varValue_a)
	{
		insert(varValue_a);

		return m_objThis;
	};

	// the values on the branch from the root down to a real value's parent, root first; [] for the root or a
	// value not held
	this.ancestors = function(objValue_a)
	{
		var arrResult = [];
		var objNode = m_objRoot;
		var intCompare = 0;
		var blnFound = false;

		while (objNode !== null && !blnFound)
		{
			intCompare = jnumber(objValue_a).compare(objNode.objValue);

			if (intCompare === 0)
			{
				blnFound = true;
			}
			else
			{
				arrResult.push(jnumber(objNode.objValue));
				objNode = (intCompare < 0) ? objNode.objLeft : objNode.objRight;
			}
		}

		if (!blnFound)
		{
			arrResult = [];
		}
		else
		{
			doNothing();
		}

		return arrResult;
	};

	// how many values have been added, marks included, as a JNumber
	this.count = function()
	{
		return jnumber(m_objTotal);
	};

	// the longest branch, in nodes
	this.depth = function()
	{
		var intResult = 0;

		function measure(objNode_a, intDepth_a)
		{
			if (objNode_a !== null)
			{
				if (intDepth_a > intResult)
				{
					intResult = intDepth_a;
				}
				else
				{
					doNothing();
				}

				measure(objNode_a.objLeft, intDepth_a + 1);
				measure(objNode_a.objRight, intDepth_a + 1);
			}
			else
			{
				doNothing();
			}
		}

		measure(m_objRoot, 1);

		return intResult;
	};

	// the counts of failed and half-failed observations: { objPoison, objGhost } as JNumbers
	this.marks = function()
	{
		return { objPoison: (m_objPoison === null) ? jnumber(0) : jnumber(m_objPoison.objCount), objGhost: (m_objGhost === null) ? jnumber(0) : jnumber(m_objGhost.objCount) };
	};

	// the node holding a value, or null; '#' and "#'" find the mark nodes. For JTree's own use.
	this.node = function(objValue_a)
	{
		return find(objValue_a);
	};

	// how many distinct real values the tree holds
	this.nodes = function()
	{
		return m_intNodes;
	};

	// the parent map of the tree: rows [value, parent value] in order, the root's parent being itself. For
	// looking at the shape the rule built.
	this.parents = function()
	{
		var arrRows = [];

		function visit(objNode_a, objParent_a)
		{
			if (objNode_a !== null)
			{
				visit(objNode_a.objLeft, objNode_a);
				arrRows.push([jnumber(objNode_a.objValue), jnumber(objParent_a.objValue)]);
				visit(objNode_a.objRight, objNode_a);
			}
			else
			{
				doNothing();
			}
		}

		if (m_objRoot !== null)
		{
			visit(m_objRoot, m_objRoot);
		}
		else
		{
			doNothing();
		}

		return jmatrix(arrRows);
	};

	// the proof document of the tree, node by node: the walk is in strict order (each real value greater than
	// the one before), every count is at least 1, the counts and the marks sum to count(), every real node's
	// parent is its nearest ancestor on one side (the branches are consistent with the walk; which neighbour
	// the placement rule chose cannot be read back without the arrival order, so that is not claimed), and
	// each node's tree of what follows is a part with its own document. The reads that depend on all this are
	// proven by it.
	this.proof = function()
	{
		var objDocument = new JProof('a JTree of ' + m_objThis.count() + ' values, ' + m_intNodes + ' distinct', null, { divideByZero: true });
		var arrWalk = m_objThis.walk();
		var intI = 0;

		for (intI = 0; intI < arrWalk.length; intI = intI + 1)
		{
			objDocument.check('node ' + arrWalk[intI].objValue.toString() + ' in order', 'greater than the node before it in the walk', jtreeOrderCheck(m_objThis, intI));
			objDocument.check('node ' + arrWalk[intI].objValue.toString() + ' counted', 'its count is at least 1', jtreeCountCheck(arrWalk[intI]));
			objDocument.check('node ' + arrWalk[intI].objValue.toString() + ' placed', 'its parent is its nearest ancestor on one side', jtreePlacedCheck(m_objThis, arrWalk[intI].objValue));

			if (arrWalk[intI].objNext !== null)
			{
				objDocument.arrParts.push({ strName: 'after ' + arrWalk[intI].objValue.toString(), objProof: arrWalk[intI].objNext.proof() });
			}
			else
			{
				doNothing();
			}
		}

		objDocument.check('total', 'the counts of the real values and the marks sum to count()', function()
		{
			var objSum = jnumber(0);
			var arrNodes = m_objThis.walk();
			var intJ = 0;

			for (intJ = 0; intJ < arrNodes.length; intJ = intJ + 1)
			{
				objSum = jnumber(objSum).add(arrNodes[intJ].objCount).result();
			}

			return jnumber(objSum).add(m_objThis.marks().objPoison).add(m_objThis.marks().objGhost).result().equal(m_objThis.count());
		});

		return objDocument;
	};

	// a read: a registered entry of g_objJTreeReads with its parameters (null for none); the callback, if
	// given, gets the result and may return a replacement
	this.read = function(strName_a, objParameters_a, fnAfter_a)
	{
		var varResult = null;
		var varReturned = null;

		if (!g_objJTreeReads.hasOwnProperty(strName_a))
		{
			throw new Error('JTree: no read named ' + strName_a);
		}

		varResult = g_objJTreeReads[strName_a](m_objThis, objParameters_a);

		if (fnAfter_a !== undefined)
		{
			if (typeof fnAfter_a !== 'function')
			{
				throw new Error('JTree: read callback must be a function');
			}

			varReturned = fnAfter_a(varResult, { strWhat: 'read ' + strName_a });

			if (varReturned !== undefined)
			{
				varResult = varReturned;
			}
			else
			{
				doNothing();
			}
		}
		else
		{
			doNothing();
		}

		return varResult;
	};

	// values with counts, in order, then the marks, as "value:count" joined by spaces
	this.toString = function()
	{
		var arrWalk = m_objThis.walk();
		var arrParts = [];
		var intI = 0;

		for (intI = 0; intI < arrWalk.length; intI = intI + 1)
		{
			arrParts.push(arrWalk[intI].objValue.toString() + ':' + arrWalk[intI].objCount.toString());
		}

		if (m_objPoison !== null)
		{
			arrParts.push('#:' + m_objPoison.objCount.toString());
		}
		else
		{
			doNothing();
		}

		if (m_objGhost !== null)
		{
			arrParts.push("#':" + m_objGhost.objCount.toString());
		}
		else
		{
			doNothing();
		}

		return arrParts.join(' ');
	};

	// the tree of what follows a sequence of values, or null when the sequence has not been seen; an empty
	// sequence is this tree
	this.under = function(arrContext_a)
	{
		var objTree = m_objThis;
		var objNode = null;
		var intI = 0;

		for (intI = 0; intI < arrContext_a.length && objTree !== null; intI = intI + 1)
		{
			objNode = objTree.node(jnumber(arrContext_a[intI]));
			objTree = (objNode === null) ? null : objNode.objNext;
		}

		return objTree;
	};

	// proof().verify()
	this.verify = function()
	{
		return m_objThis.proof().verify();
	};

	// the nodes in order: [{ objValue, objCount, intOrdinal }, ...]
	this.walk = function()
	{
		var arrOut = [];

		walkNode(m_objRoot, arrOut);

		return arrOut;
	};
}

if (typeof module !== 'undefined')
{
	module.exports = { JTree: JTree, jtree: jtree, g_objJTreeReads: g_objJTreeReads };
}
