import mongoose from 'mongoose';
import User from './models/User.js';
import { config } from './config/env.js';

const seedUser = async () => {
    if (process.env.NODE_ENV === 'production') {
        console.error('Seeding is disabled when NODE_ENV=production');
        process.exit(1);
        return;
    }

    const seedEmail = process.env.SEED_EMAIL?.trim();
    const seedPassword = process.env.SEED_PASSWORD;

    if (!seedEmail || !seedPassword) {
        console.error('SEED_EMAIL and SEED_PASSWORD must both be set');
        process.exit(1);
        return;
    }

    try {
        await mongoose.connect(config.MONGO_URI);
        console.log('MongoDB Connected for Seeding');

        // Check if user exists
        const existingUser = await User.findOne({ email: seedEmail });
        if (existingUser) {
            console.log('Test user already exists.');
        } else {
            // Create user (Mongoose pre-save hook handles hashing)
            await User.create({
                username: 'Test User',
                email: seedEmail,
                password: seedPassword
            });
            console.log('Successfully seeded the configured user');
        }

        process.exit(0);
    } catch (error) {
        // Message only: the full error object carries the rejected password.
        console.error('Seeding Error:', error.message);
        process.exit(1);
    }
};

seedUser();
