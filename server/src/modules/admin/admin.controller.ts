import type { RequestHandler } from 'express';
import type {
  AdminBookingListQuery,
  AdminEventListQuery,
  AdminModerateEventInput,
  AdminPaymentReviewListQuery,
  AdminUpdateRoleInput,
  AdminUserListQuery,
} from '@eventsync/shared';
import { requestAuditMeta } from '../audit/audit.service';
import {
  cancelPendingBooking,
  getAdminBooking,
  getAdminOverview,
  getPaymentReview,
  initiateRefund,
  listAdminBookings,
  listAdminEvents,
  listAdminUsers,
  listPaymentReviews,
  moderateEvent,
  recheckPaymentReview,
  updateUserRole,
  verifyRefund,
} from './admin.service';

export const adminOverview: RequestHandler = async (_req, res) => {
  const overview = await getAdminOverview();
  res.status(200).json({ data: overview });
};

export const listUsers: RequestHandler = async (req, res) => {
  const query = req.validatedQuery as AdminUserListQuery;
  res.status(200).json({ data: await listAdminUsers(query) });
};

export const changeUserRole: RequestHandler = async (req, res) => {
  const { id } = req.validatedParams as { id: string };
  const input = req.validatedBody as AdminUpdateRoleInput;
  const result = await updateUserRole(req.user!.id, id, input, requestAuditMeta(req));

  res.status(200).json({ data: result });
};

export const listEvents: RequestHandler = async (req, res) => {
  const query = req.validatedQuery as AdminEventListQuery;
  res.status(200).json({ data: await listAdminEvents(query) });
};

export const moderate: RequestHandler = async (req, res) => {
  const { id } = req.validatedParams as { id: string };
  const input = req.validatedBody as AdminModerateEventInput;
  const result = await moderateEvent(req.user!.id, id, input, requestAuditMeta(req));

  res.status(200).json({ data: result });
};

export const listBookings: RequestHandler = async (req, res) => {
  const query = req.validatedQuery as AdminBookingListQuery;
  res.status(200).json({ data: await listAdminBookings(query) });
};

export const getBooking: RequestHandler = async (req, res) => {
  const { id } = req.validatedParams as { id: string };
  res.status(200).json({ data: await getAdminBooking(id) });
};

export const cancelBooking: RequestHandler = async (req, res) => {
  const { id } = req.validatedParams as { id: string };
  const { reason } = req.validatedBody as { reason: string };
  const result = await cancelPendingBooking(
    req.user!.id,
    id,
    reason,
    requestAuditMeta(req),
  );

  res.status(200).json({ data: result });
};

export const listReviews: RequestHandler = async (req, res) => {
  const query = req.validatedQuery as AdminPaymentReviewListQuery;
  res.status(200).json({ data: await listPaymentReviews(query) });
};

export const getReview: RequestHandler = async (req, res) => {
  const { paymentId } = req.validatedParams as { paymentId: string };
  res.status(200).json({ data: await getPaymentReview(paymentId) });
};

export const recheckReview: RequestHandler = async (req, res) => {
  const { paymentId } = req.validatedParams as { paymentId: string };
  const result = await recheckPaymentReview(
    req.user!.id,
    paymentId,
    requestAuditMeta(req),
  );

  res.status(200).json({ data: result });
};

export const initiateReviewRefund: RequestHandler = async (req, res) => {
  const { paymentId } = req.validatedParams as { paymentId: string };
  const result = await initiateRefund(req.user!.id, paymentId, requestAuditMeta(req));

  res.status(200).json({ data: result });
};

export const verifyReviewRefund: RequestHandler = async (req, res) => {
  const { paymentId } = req.validatedParams as { paymentId: string };
  const result = await verifyRefund(req.user!.id, paymentId, requestAuditMeta(req));

  res.status(200).json({ data: result });
};
