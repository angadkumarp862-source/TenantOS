const env = require('../config/env');
const authService = require('../services/authService');

const REFRESH_COOKIE_NAME = 'tenantos_refresh';

const setRefreshCookie = (res, token, expiresAt) => {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    expires: expiresAt,
    path: '/api/auth',
  });
};

const clearRefreshCookie = (res) => {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: '/api/auth',
  });
};

const register = async (req, res, next) => {
  try {
    const result = await authService.registerUser({
      models: req.models,
      tenant: req.tenant,
      payload: req.body,
      userAgent: req.headers['user-agent'],
    });
    setRefreshCookie(res, result.refreshToken, result.expiresAt);
    res.status(201).json({
      success: true,
      message: 'Account created successfully.',
      data: {
        user: result.user,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
      },
    });
  } catch (err) {
    next(err);
  }
};

const login = async (req, res, next) => {
  try {
    const result = await authService.loginUser({
      models: req.models,
      tenant: req.tenant,
      payload: req.body,
      userAgent: req.headers['user-agent'],
    });
    setRefreshCookie(res, result.refreshToken, result.expiresAt);
    res.status(200).json({
      success: true,
      message: 'Logged in successfully.',
      data: {
        user: result.user,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
      },
    });
  } catch (err) {
    next(err);
  }
};

const refresh = async (req, res, next) => {
  try {
    const rawRefreshToken =
      req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken || '';
    const result = await authService.refreshSession({
      models: req.models,
      tenant: req.tenant,
      rawRefreshToken,
      userAgent: req.headers['user-agent'],
    });
    setRefreshCookie(res, result.refreshToken, result.expiresAt);
    res.status(200).json({
      success: true,
      data: {
        user: result.user,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
      },
    });
  } catch (err) {
    clearRefreshCookie(res);
    next(err);
  }
};

const logout = async (req, res, next) => {
  try {
    const rawRefreshToken =
      req.cookies?.[REFRESH_COOKIE_NAME] || req.body?.refreshToken || '';
    await authService.logoutUser({ models: req.models, rawRefreshToken });
    clearRefreshCookie(res);
    res.status(200).json({
      success: true,
      message: 'Logged out successfully.',
    });
  } catch (err) {
    next(err);
  }
};

const me = async (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      user: authService.sanitizeUserResponse(req.user),
    },
  });
};

const forgotPassword = async (req, res, next) => {
  try {
    const result = await authService.requestPasswordReset({
      models: req.models,
      tenant: req.tenant,
      email: req.body.email,
    });
    res.status(200).json({
      success: true,
      message: 'If an account with that email exists, a password reset link has been generated.',
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

const resetPassword = async (req, res, next) => {
  try {
    await authService.resetPassword({
      models: req.models,
      tenant: req.tenant,
      rawToken: req.body.token,
      newPassword: req.body.password,
    });
    res.status(200).json({
      success: true,
      message: 'Password reset successfully. You can now sign in.',
    });
  } catch (err) {
    next(err);
  }
};

const changePassword = async (req, res, next) => {
  try {
    await authService.changePassword({
      models: req.models,
      userId: req.userId,
      currentPassword: req.body.currentPassword,
      newPassword: req.body.newPassword,
    });
    clearRefreshCookie(res);
    res.status(200).json({
      success: true,
      message: 'Password changed successfully. Please sign in again on other devices.',
    });
  } catch (err) {
    next(err);
  }
};

const updateMe = async (req, res, next) => {
  try {
    const user = await authService.updateProfile({
      models: req.models,
      userId: req.userId,
      payload: req.body,
    });
    res.status(200).json({
      success: true,
      message: 'Profile updated successfully.',
      data: { user },
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  register,
  login,
  refresh,
  logout,
  me,
  forgotPassword,
  resetPassword,
  changePassword,
  updateMe,
};
