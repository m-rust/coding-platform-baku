import prisma from '../../db.js';
import { toCodeforcesInput, toCodeforcesOutput } from '../services/toCodeforces.js';

const createProblem = async (req,res) => {
    try{
        const {title, description, difficulty, tags, testCases} = req.body;

        const problem = await prisma.problem.create({
            data : {
                title : title.trim(),
                description : description.trim(),
                difficulty : difficulty.toLowerCase(),
                tags : tags || [],
                createdById : req.user.id,
                testCases : {
                    create : testCases.map(tc => ({
                        input: toCodeforcesInput(tc.input),
                        expectedOutput: toCodeforcesOutput(tc.expectedOutput),
                        isHidden: tc.isHidden || false
                    }))
                }
            },
            include: {
                testCases: {
                    where: { isHidden: false }
                },
                createdBy: {
                    select: {
                        id: true,
                        name: true,
                        email: true
                    }
                }
            }
        });

        res.status(201).json({
            message: 'Problem created successfully',
            problem
        });
    }
    catch(error){
        res.status(500).json({ error: 'Failed to create problem' });
    }
}

const updateProblem = async(req,res) => {
    try{
        const {title, description, difficulty, tags} = req.body;

        if(!title || !description || !difficulty){
            return res.status(400).json({ error: 'Title, description, and difficulty are required'});
        }

        if(typeof title !== 'string' || title.trim().length < 3){
            return res.status(400).json({error: 'Title must be at least 3 characters'});
        }

        if(title.length > 200){
            return res.status(400).json({error: 'Title must be less than 200 characters'});
        }

        if(typeof description !== 'string' || description.trim().length < 10){
            return res.status(400).json({error: 'Description must be at least 10 characters'});
        }

        if (!['easy', 'medium', 'hard'].includes(difficulty.toLowerCase())) {
            return res.status(400).json({error: "Difficulty must be 'easy', 'medium', or 'hard'"});
        }

        if (tags !== undefined && !Array.isArray(tags)) {
            return res.status(400).json({error: 'Tags must be an array'});
        }

        if (tags && tags.length > 0) {
            for (let i = 0; i < tags.length; i++) {
                if (typeof tags[i] !== 'string' || tags[i].trim() === '') {
                    return res.status(400).json({error: `Tag ${i + 1} must be a non-empty string`});
                }
            }
        }

        const updated = await prisma.problem.update({
            where : {id : req.problem.id},
            data : {
                title: title.trim(),
                description: description.trim(),
                difficulty: difficulty.toLowerCase(),
                tags
            }
        })

        return res.json({problem : updated});

    }
    catch(error){
        console.error('Update problem error:', error);
        return res.status(500).json({error : "Server error"});
    }
}

const getProblem = async(req,res) => {
    try{
        const problemId = parseInt(req.params.id);

        if(isNaN(problemId)){
            return res.status(400).json({error : "Invalid problem ID"});
        }

        const currProblem = await prisma.problem.findUnique({
            where : {id : problemId},
            include : {
                testCases: {
                    where: { isHidden: false }
                },
                createdBy: {
                    select: {
                        id: true,
                        name: true
                    }
                }
            }
        })

        if(!currProblem){
            return res.status(404).json({error : "This problem doesn't exist"});
        }
        return res.json({problem : currProblem});

    }
    catch(error){
        console.error('Get problem error:', error);
        return res.status(500).json({error : "Server error"});
    }
}

// Sorting for the problem list. `sort` is one of SORT_FIELDS, `order` is
// asc or desc; anything else falls back to the default (newest first).
const SORT_FIELDS = ['difficulty', 'acceptance'];
const DIFFICULTY_ORDER = ['easy', 'medium', 'hard'];
// Applied after the chosen sort so problems that tie keep a stable order,
// the same order as the unsorted list.
const DEFAULT_ORDER = [{ createdAt: 'desc' }, { id: 'desc' }];

// Difficulty is stored as text, and alphabetical order would put "hard"
// before "medium". So the list is treated as one bucket per level, in rank
// order: count each bucket, then fetch only the slice of each bucket that
// falls inside the requested page. That's one groupBy plus at most one
// findMany per level the page touches, and the same `where` as everywhere
// else, so filters and page numbers behave exactly as they do unsorted.
const findProblemsByDifficulty = async ({ where, skip, take, order, include }) => {
    const groups = await prisma.problem.groupBy({
        by: ['difficulty'],
        where,
        _count: { _all: true }
    });
    const countOf = Object.fromEntries(groups.map(g => [g.difficulty, g._count._all]));

    // Any value outside easy/medium/hard (old or hand-edited rows) goes last
    // rather than vanishing from the list.
    const others = Object.keys(countOf).filter(d => !DIFFICULTY_ORDER.includes(d)).sort();
    const levels = order === 'desc'
        ? [...DIFFICULTY_ORDER].reverse().concat(others)
        : DIFFICULTY_ORDER.concat(others);

    const problems = [];
    let offset = skip;
    let remaining = take;

    for (const level of levels) {
        if (remaining <= 0) break;
        const inLevel = countOf[level] || 0;
        if (offset >= inLevel) {
            offset -= inLevel;
            continue;
        }
        const rows = await prisma.problem.findMany({
            where: { AND: [where, { difficulty: level }] },
            orderBy: DEFAULT_ORDER,
            skip: offset,
            take: remaining,
            include
        });
        problems.push(...rows);
        remaining -= rows.length;
        offset = 0;
    }

    return problems;
};

const getAllProblems = async (req, res) => {
    try {
        const userId = req.user?.id;

        const { difficulty, tags, search, page = 1, limit = 20 } = req.query;
        const sort = SORT_FIELDS.includes(req.query.sort) ? req.query.sort : null;
        const order = req.query.order === 'desc' ? 'desc' : 'asc';

        const where = {};

        if(difficulty){
            where.difficulty = difficulty.toLowerCase();
        }

        if(tags){
            const tagArray = Array.isArray(tags) ? tags : [tags];
            where.tags = {
                hasEvery: tagArray
            };
        }

        if(search){
            where.OR = [
                { title: { contains: search, mode: 'insensitive' } },
                { description: { contains: search, mode: 'insensitive' } }
            ];
        }

        const skip = (parseInt(page) - 1) * parseInt(limit);
        const take = parseInt(limit);

        const include = {
            createdBy: {
                select: {
                    id: true,
                    name: true
                }
            },
            _count: {
                select: {
                    testCases: true
                }
            }
        };

        const findPage = () => {
            if (sort === 'difficulty') {
                return findProblemsByDifficulty({ where, skip, take, order, include });
            }
            return prisma.problem.findMany({
                where,
                skip,
                take,
                orderBy: sort === 'acceptance'
                    ? [{ acceptanceRate: order }, ...DEFAULT_ORDER]
                    : DEFAULT_ORDER,
                include
            });
        };

        const [problems, totalCount] = await Promise.all([
            findPage(),
            prisma.problem.count({ where })
        ]);

        let progressMap = {};
        if (userId) {
            const userProgress = await prisma.problemProgress.findMany({
                where: { userId: userId }
            });

            userProgress.forEach(p => {
                progressMap[p.problemId] = p.status;
            });
        }

        const totalPages = Math.ceil(totalCount / take);
        const hasMore = page < totalPages;

        return res.status(200).json({
            problems: problems.map(p => ({
                id: p.id,
                title: p.title,
                difficulty: p.difficulty,
                tags: p.tags,
                acceptanceRate: p.acceptanceRate,
                totalSubmissions: p.totalSubmissions,
                myStatus: progressMap[p.id] || 'not_attempted',
                createdBy: p.createdBy.name,
                testCaseCount: p._count?.testCases ?? 0
            })),
            pagination: {
                currentPage: parseInt(page),
                totalPages,
                totalCount,
                limit: take,
                hasMore
            }
        });

    } catch (error) {
        console.error('Get all problems error:', error);
        return res.status(500).json({
            error: "Server error"
        });
    }
};

const deleteProblem = async (req, res) => {
    try {
        const problemId = parseInt(req.params.id);

        if(isNaN(problemId)){
            return res.status(400).json({error: "Invalid problem ID"});
        }

        await prisma.problem.delete({where: { id: problemId }});

        return res.status(200).json({message: "Problem deleted successfully"});

    }
    catch(error){
        console.error('Delete problem error:', error);
        return res.status(500).json({error: "Failed to delete problem"});
    }
};

const getAllTags = async (req, res) => {
    try {
        const result = await prisma.$queryRaw`
            SELECT DISTINCT unnest(tags) AS tag
            FROM "Problem"
            ORDER BY tag
        `;
        const tags = (result || []).map((r) => r.tag).filter(Boolean);
        return res.status(200).json({ tags });
    } catch (error) {
        console.error('Get all tags error:', error);
        return res.status(500).json({ error: 'Server error' });
    }
};

export { createProblem, updateProblem, getProblem, getAllProblems, deleteProblem, getAllTags }