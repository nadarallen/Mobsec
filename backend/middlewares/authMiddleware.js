import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { config } from '../config/env.js';

export const protect = async (req, res, next) => {
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer') ? header.split(' ')[1] : undefined;

    // Return here: a second response would throw and take the process down.
    if (!token) {
        return res.status(401).json({ error: 'Not authorized, no token' });
    }

    try {
        const decoded = jwt.verify(token, config.JWT_SECRET);

        req.user = await User.findById(decoded.id).select('-password');
        if (!req.user) {
            return res.status(401).json({ error: 'Not authorized, user not found' });
        }

        next();
    } catch (error) {
        console.error(error);
        return res.status(401).json({ error: 'Not authorized, token failed' });
    }
};
