import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { config } from '../config/env.js';

export const protect = async (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Not authorized, no token' });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
        return res.status(401).json({ error: 'Not authorized, no token' });
    }

    try {
        const decoded = jwt.verify(token, config.JWT_SECRET, {
            algorithms: ['HS256']
        });

        if (!decoded || typeof decoded !== 'object' || !decoded.id) {
            return res.status(401).json({ error: 'Not authorized, token failed' });
        }

        req.user = await User.findById(decoded.id).select('-password');
        if (!req.user) {
            return res.status(401).json({ error: 'Not authorized, user not found' });
        }

        return next();
    } catch {
        return res.status(401).json({ error: 'Not authorized, token failed' });
    }
};
