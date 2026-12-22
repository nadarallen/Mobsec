// Preloaded into seed.js by the tests so it runs with no database.
import mongoose from 'mongoose';

mongoose.connect = async (uri) => { console.log(`stub connect ${uri}`); };
mongoose.Model.findOne = async () => null;
