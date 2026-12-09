import { UserModel } from "../../auth/models/user.model.js";

/**
 * Re-load the authenticated account from MySQL before applying role-based
 * appointment authorization. This fails closed if the database is unavailable
 * or the account no longer exists.
 */
export async function requireCurrentUser(req, res, next) {
  try {
    const user = await UserModel.findById(req.user?.id);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "The authenticated account no longer exists.",
      });
    }

    req.user = user;
    return next();
  } catch (error) {
    console.error("Appointment account verification failed:", error.message);
    return res.status(503).json({
      success: false,
      message: "Account verification is temporarily unavailable.",
    });
  }
}
