const crypto = require('crypto');
const mongoose = require('mongoose');

const PRIVATE_FIELDS = ['password', 'setupCodeHash', 'setupCodeExpiresAt', 'tokenVersion'];
const SETUP_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SETUP_CODE_LENGTH = 10;
const SETUP_CODE_DAYS = 7;

const driverSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    licenseNumber: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        uppercase: true
    },
    contactNumber: {
        type: String,
        required: true,
        trim: true,
        validate: {
            validator: function (v) {
                return /^(?:0|\+94)[1-9]\d{8}$/.test(v);
            },
            message: props => `${props.value} is not a valid Sri Lankan phone number! Must be 10 digits starting with 0 or in +94 format.`
        }
    },
    email: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        lowercase: true
    },
    // Private fields are never loaded unless a query asks for them, and never sent as JSON.
    password: {
        type: String,
        default: null,
        select: false
    },
    setupCodeHash: {
        type: String,
        select: false
    },
    setupCodeExpiresAt: {
        type: Date,
        select: false
    },
    // Increased to sign the driver out everywhere
    tokenVersion: {
        type: Number,
        default: 0,
        select: false
    },
    experienceLevel: {
        type: String,
        enum: ['Junior', 'Mid-Level', 'Senior', 'Expert'],
        default: 'Junior'
    },
    safetyScore: {
        type: Number,
        min: 0,
        max: 100,
        default: 100
    },
    status: {
        type: String,
        enum: ['available', 'on-trip', 'off-duty'],
        default: 'available'
    },
    currentVehicle: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Vehicle',
        default: null
    },
    currentTrip: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Trip',
        default: null
    }
}, {
    timestamps: true,
    toJSON: {
        transform: (doc, ret) => {
            PRIVATE_FIELDS.forEach((field) => delete ret[field]);
            return ret;
        }
    }
});

driverSchema.statics.hashSetupCode = (code) =>
    crypto.createHash('sha256').update(String(code).toUpperCase().replace(/[^A-Z0-9]/g, '')).digest('hex');

/**
 * Give a driver a one-time code for choosing a password.
 * Their old password and any signed-in devices stop working.
 * @returns {{code: String, expiresAt: Date}|null} null if the driver doesn't exist
 */
driverSchema.statics.issueSetupCode = async function (driverId) {
    const code = Array.from(
        { length: SETUP_CODE_LENGTH },
        () => SETUP_CODE_ALPHABET[crypto.randomInt(SETUP_CODE_ALPHABET.length)]
    ).join('');
    const expiresAt = new Date(Date.now() + SETUP_CODE_DAYS * 24 * 60 * 60 * 1000);

    const driver = await this.findByIdAndUpdate(driverId, {
        $set: { password: null, setupCodeHash: this.hashSetupCode(code), setupCodeExpiresAt: expiresAt },
        $inc: { tokenVersion: 1 }
    });
    return driver ? { code: `${code.slice(0, 5)}-${code.slice(5)}`, expiresAt } : null;
};

module.exports = mongoose.model('Driver', driverSchema);
