import { Router } from 'express';
import { adminRouter } from '../modules/admin/admin.routes';
import { authRouter } from '../modules/auth/auth.routes';
import { bookingRouter } from '../modules/bookings/bookings.routes';
import { eventRouter } from '../modules/events/events.routes';
import { organizerEventRouter } from '../modules/events/organizer-events.routes';
import { organizerDashboardRouter } from '../modules/organizer-dashboard/organizer-dashboard.routes';
import { paymentRouter } from '../modules/payments/payments.routes';
import { holdRouter } from '../modules/seats/hold.routes';
import { ticketRouter } from '../modules/tickets/tickets.routes';

export const apiRouter = Router();

apiRouter.use('/auth', authRouter);
apiRouter.use('/events', eventRouter);
apiRouter.use('/holds', holdRouter);
apiRouter.use('/bookings', bookingRouter);
apiRouter.use('/payments', paymentRouter);
apiRouter.use('/tickets', ticketRouter);
apiRouter.use('/organizer', organizerDashboardRouter);
apiRouter.use('/organizer/events', organizerEventRouter);
apiRouter.use('/admin', adminRouter);
