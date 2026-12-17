import jwt from 'jsonwebtoken';
import { z } from 'zod';
import User from '../models/User.js';
import { config } from '../config/env.js';

const emailSchema = z
    .string('Email must be a string')
    .trim()
    .toLowerCase()
    .pipe(z.email('Invalid email format'));

const registerSchema = z.object({
    username: z
        .string('Username must be a string')
        .trim()
        .min(3, 'Username must be at least 3 characters'),
    email: emailSchema,
    password: z
        .string('Password must be a string')
        .min(10, 'Password must be at least 10 characters')
});

const loginSchema = z.object({
    email: emailSchema,
    password: z.string('Password must be a string').min(1, 'Password is required')
});

const parseBody = (schema, body, res) => {
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid request body' });
        return null;
    }
    return parsed.data;
};

const generateToken = (id) => {
    return jwt.sign({ id }, config.JWT_SECRET, {
        algorithm: 'HS256',
        expiresIn: '1h'
    });
};

/**
 * @desc    Register a new user
 * @route   POST /api/auth/register
 * @access  Public
 */
export const registerUser = async (req, res, next) => {
    const data = parseBody(registerSchema, req.body, res);
    if (!data) return;

    try {
        const { username, email, password } = data;

        const userExists = await User.findOne({ $or: [{ email }, { username }] });
        if (userExists) {
            return res.status(409).json({ error: 'User already exists' });
        }

        const user = await User.create({ username, email, password });

        return res.status(201).json({
            _id: user._id,
            username: user.username,
            email: user.email,
            token: generateToken(user._id)
        });
    } catch (error) {
        if (error?.code === 11000) {
            return res.status(409).json({ error: 'User already exists' });
        }
        return next(error);
    }
};

/**
 * @desc    Auth user & get token
 * @route   POST /api/auth/login
 * @access  Public
 */
export const loginUser = async (req, res, next) => {
    const data = parseBody(loginSchema, req.body, res);
    if (!data) return;

    try {
        const { email, password } = data;

        const user = await User.findOne({ email }).select('+password');

        if (user && (await user.matchPassword(password))) {
            return res.json({
                _id: user._id,
                username: user.username,
                email: user.email,
                token: generateToken(user._id)
            });
        }

        return res.status(401).json({ error: 'Invalid email or password' });
    } catch (error) {
        return next(error);
    }
};
