import { afterEach, describe, expect, it, vi } from 'vitest';
import Scan from '../models/Scan.js';
import { getScanStatus } from '../controllers/scanController.js';
import { errorHandler } from '../middlewares/errorHandler.js';
import { fileFilter } from '../middlewares/uploadMiddleware.js';

const makeRes = () => ({
    headersSent: false,
    statusCode: 0,
    body: null,
    status(code) {
        this.statusCode = code;
        return this;
    },
    json(payload) {
        this.body = payload;
        return this;
    }
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('upload and request errors', () => {
    it.each([
        ['wrong extension', 'app.txt', 'application/vnd.android.package-archive', 'Only Android (.apk) files are allowed.'],
        ['wrong MIME type', 'app.apk', 'text/plain', 'Invalid file type detected.']
    ])('rejects uploads with a %s as a client error', (_case, originalname, mimetype, message) => {
        let callbackError;
        let accepted;

        fileFilter({}, { originalname, mimetype }, (error, result) => {
            callbackError = error;
            accepted = result;
        });

        expect(accepted).toBe(false);
        expect(callbackError).toMatchObject({
            message,
            status: 400,
            expose: true
        });

        const res = makeRes();
        errorHandler(callbackError, {}, res, vi.fn());
        expect(res.statusCode).toBe(400);
        expect(res.body).toEqual({ error: message });
    });

    it('returns 400 for Multer errors other than file-size limits', () => {
        const res = makeRes();
        const error = Object.assign(new Error('Unexpected field'), {
            name: 'MulterError',
            code: 'LIMIT_UNEXPECTED_FILE'
        });

        errorHandler(error, {}, res, vi.fn());

        expect(res.statusCode).toBe(400);
        expect(res.body).toEqual({ error: 'Invalid upload' });
    });
});

describe('scan status', () => {
    it('calculates risk assessment when the completed scan score is zero', async () => {
        const scan = {
            user: { toString: () => 'user-id' },
            status: 'completed',
            securityScore: 0,
            toObject: () => ({ status: 'completed', securityScore: 0 })
        };
        vi.spyOn(Scan, 'findById').mockResolvedValue(scan);
        const res = makeRes();
        const next = vi.fn();

        await getScanStatus(
            { params: { id: 'scan-id' }, user: { _id: 'user-id' } },
            res,
            next
        );

        expect(res.statusCode).toBe(200);
        expect(res.body.riskAssessment).toEqual({
            category: 'High Risk',
            msg: 'MobSF gave this app a low score. Fix the high-severity findings before release.'
        });
        expect(next).not.toHaveBeenCalled();
    });
});
