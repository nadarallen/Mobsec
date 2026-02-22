import mongoose from 'mongoose';
import { config } from './config/env.js';
import Scan from './models/Scan.js';

const clearDatabase = async () => {
    try {
        await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/mobsfDB');
        console.log('Connected to MongoDB.');

        await Scan.deleteMany({});
        console.log('Cleared all Scan history.');

        mongoose.connection.close();
        process.exit(0);
    } catch (error) {
        console.error('Error clearing database:', error);
        process.exit(1);
    }
};

clearDatabase();
