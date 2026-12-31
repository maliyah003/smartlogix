const express = require('express');
const router = express.Router();
const Job = require('../models/job.model');
const Trip = require('../models/trip.model');
const Notification = require('../models/notification.model');
const firebaseService = require('../services/firebase.service');
const { noteLimiter, trackingLimiter, trackingMissLimiter } = require('../middleware/rateLimit');

const MAX_NOTE_LENGTH = 500;

/** The 9 digits after 0 or +94, so 0712345678 and +94 71 234 5678 match. Empty if it isn't a phone number. */
const normalizePhone = (phone) =>
    String(phone || '').replace(/[\s()-]/g, '').match(/^(?:0|\+?94)(\d{9})$/)?.[1] || '';

/** Does this phone number belong to the customer or the person receiving the delivery? */
const isCustomerPhone = (job, phone) => {
    const given = normalizePhone(phone);
    return (
        given !== '' &&
        [job.customer?.phone, job.delivery?.contactPhone].some((known) => normalizePhone(known) === given)
    );
};

/** Anyone with a job ID can see this, so it has no contact details, prices or notes. */
const toPublicTracking = (job) => {
    const trip = job.assignedTrip;
    return {
        jobId: job.jobId,
        status: job.status,
        cargo: { type: job.cargo?.type, weight: job.cargo?.weight, volume: job.cargo?.volume },
        pickup: { location: job.pickup?.location },
        delivery: { location: job.delivery?.location },
        hasDeliveryNote: Boolean(job.specialInstructions),
        assignedVehicle: job.assignedVehicle && {
            registrationNumber: job.assignedVehicle.registrationNumber,
            vehicleType: job.assignedVehicle.vehicleType
        },
        assignedTrip: trip && {
            tripId: trip.tripId,
            status: trip.status,
            route: { coordinates: trip.route?.coordinates },
            // The live position is only public while the delivery is under way
            currentPosition: trip.status === 'active' ? trip.currentPosition : undefined,
            driver: trip.driver && { name: trip.driver.name }
        }
    };
};

/**
 * GET /api/customer-portal/track/:jobId
 * Get job details by ID for tracking (Public endpoint)
 */
router.get('/track/:jobId', trackingLimiter, trackingMissLimiter, async (req, res) => {
    try {
        const job = await Job.findOne({ jobId: req.params.jobId })
            .populate('assignedVehicle', 'registrationNumber vehicleType')
            .populate({
                path: 'assignedTrip',
                select: 'tripId status driver route currentPosition',
                populate: {
                    path: 'driver',
                    select: 'name'
                }
            });

        if (!job) {
            return res.status(404).json({
                success: false,
                error: 'Shipment not found'
            });
        }

        return res.status(200).json({
            success: true,
            job: toPublicTracking(job)
        });

    } catch (error) {
        console.error('Customer tracking error:', error);
        return res.status(500).json({
            success: false,
            error: 'Failed to retrieve tracking data'
        });
    }
});

/**
 * PATCH /api/customer-portal/notes/:jobId
 * Update or delete a customer delivery note (specialInstructions)
 */
router.patch('/notes/:jobId', noteLimiter, async (req, res) => {
    try {
        const { jobId } = req.params;
        const { phone } = req.body || {};
        const note = req.body?.note ?? '';
        if (typeof note !== 'string' || note.length > MAX_NOTE_LENGTH) {
            return res.status(400).json({
                success: false,
                error: `Note must be text of up to ${MAX_NOTE_LENGTH} characters`
            });
        }

        const job = await Job.findOne({ jobId: jobId });
        if (!job || !isCustomerPhone(job, phone)) {
            return res.status(403).json({
                success: false,
                error: 'That phone number does not match this shipment'
            });
        }

        job.specialInstructions = note;
        await job.save();

        if (job.assignedTrip) {
            const trip = await Trip.findById(job.assignedTrip).populate('driver');
            if (trip) {
                const isPrimary = trip.primaryJob.toString() === job._id.toString();
                const jobType = isPrimary ? 'primaryJob' : 'backhaulJob';

                await firebaseService.updateCustomerNoteFirebase(trip.tripId, jobType, job.specialInstructions);

                if (trip.driver && trip.status !== 'completed' && trip.status !== 'cancelled') {
                    const noticeText = note ? `Customer added a delivery note for ${jobId}` : `Customer removed the delivery note for ${jobId}`;
                    await Notification.create({
                        title: 'Delivery Note Updated',
                        message: noticeText,
                        type: 'customer_note',
                        driverId: trip.driver._id,
                        link: `/trips/${trip.tripId}`
                    });
                }
            }
        }

        res.status(200).json({
            success: true,
            hasDeliveryNote: Boolean(job.specialInstructions),
            message: 'Note updated successfully'
        });

    } catch (error) {
        console.error('Customer note update error:', error);
        res.status(500).json({ success: false, error: 'Failed to update delivery note' });
    }
});

module.exports = router;
