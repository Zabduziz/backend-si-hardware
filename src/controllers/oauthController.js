const jwt = require('jsonwebtoken')
const { userModel } = require('../models')
const { generateId } = require('../helper/idGenerator')
const {
    buildAuthorizationUrl,
    createOAuthState,
    verifyOAuthState,
    parseAllowedDomains,
    isAllowedDomain,
    isAllowedEmail,
    exchangeCodeForTokens,
    verifyGoogleIdToken
} = require('../helper/googleOidc')

const ASSISTANT_ROLE = 'AST'
const DEFAULT_ALLOWED_DOMAINS = 'unikom.ac.id'
const DEFAULT_REDIRECT_URI = 'http://localhost:3000/auth/oauth/google/callback'

const ERROR_MESSAGES = {
    access_denied: 'Login was cancelled',
    invalid_request: 'The OAuth request is incomplete',
    invalid_state: 'The OAuth session is invalid or expired',
    email_not_verified: 'Your university email is not verified',
    domain_not_allowed: 'Only unikom.ac.id accounts are allowed',
    account_conflict: 'This email is linked to a different Google account',
    account_inactive: 'This account is not activated yet',
    account_rejected: 'This account has been rejected',
    oauth_failed: 'Google login failed'
}

const readConfig = () => ({
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    redirectUri: process.env.OAUTH_REDIRECT_URI || DEFAULT_REDIRECT_URI,
    successRedirect: process.env.OAUTH_SUCCESS_REDIRECT || '',
    allowedDomains: parseAllowedDomains(process.env.OAUTH_ALLOWED_DOMAINS || DEFAULT_ALLOWED_DOMAINS)
})

const appTokenPayload = (user) => ({
    idUser: user.idUser,
    idRole: user.idRole,
    nama: user.nama
})

const fail = (res, config, code, status = 403) => {
    if (config.successRedirect) {
        return res.redirect(`${config.successRedirect}#error=${encodeURIComponent(code)}`)
    }
    return res.status(status).json({ message: ERROR_MESSAGES[code] || ERROR_MESSAGES.oauth_failed })
}

const findOrCreateUser = async (identity, email) => {
    const googleSub = String(identity.sub)
    let user = await userModel.findOne({ where: { email } })

    if (!user) {
        const idUser = await generateId(userModel, 'idUser', 'USR')
        try {
            user = await userModel.create({
                idUser,
                idRole: ASSISTANT_ROLE,
                email,
                nama: identity.name || email.split('@')[0],
                nim: null,
                password: null,
                status: 'PENDING',
                authProvider: 'google',
                googleSub
            })
        } catch (e) {
            if (e.name !== 'SequelizeUniqueConstraintError') throw e
            user = await userModel.findOne({ where: { email } })
            if (!user) throw e
        }
    }

    // Akun yang ditolak tidak boleh memicu pembuatan akun baru; lookup di atas sudah by email.
    if (user.status === 'REJECTED') {
        const error = new Error(ERROR_MESSAGES.account_rejected)
        error.code = 'account_rejected'
        throw error
    }
    if (user.status !== 'ACTIVE') {
        const error = new Error(ERROR_MESSAGES.account_inactive)
        error.code = 'account_inactive'
        throw error
    }
    if (user.googleSub && user.googleSub !== googleSub) {
        const error = new Error(ERROR_MESSAGES.account_conflict)
        error.code = 'account_conflict'
        throw error
    }
    if (!user.googleSub) {
        user.googleSub = googleSub
        user.authProvider = user.password ? 'local+google' : 'google'
        await user.save()
    }
    return user
}

const googleLogin = (req, res) => {
    const config = readConfig()
    const secret = process.env.SECRET_KEY_TOKEN
    if (!config.clientId || !config.clientSecret || !secret) {
        return res.status(500).json({ message: 'Google OAuth is not configured' })
    }

    const { state, nonce, codeChallenge } = createOAuthState(secret)
    const url = buildAuthorizationUrl({
        clientId: config.clientId,
        redirectUri: config.redirectUri,
        state,
        nonce,
        codeChallenge
    })
    return res.redirect(url)
}

const googleCallback = async (req, res) => {
    const config = readConfig()
    const secret = process.env.SECRET_KEY_TOKEN
    if (!config.clientId || !config.clientSecret || !secret) {
        return res.status(500).json({ message: 'Google OAuth is not configured' })
    }

    if (req.query.error) {
        const code = req.query.error === 'access_denied' ? 'access_denied' : 'oauth_failed'
        return fail(res, config, code)
    }

    const { code, state } = req.query
    if (!code || typeof code !== 'string' || !state || typeof state !== 'string') {
        return fail(res, config, 'invalid_request', 400)
    }

    let statePayload
    try {
        statePayload = verifyOAuthState(state, secret)
    } catch (e) {
        return fail(res, config, 'invalid_state', 400)
    }

    try {
        const tokens = await exchangeCodeForTokens({
            code,
            clientId: config.clientId,
            clientSecret: config.clientSecret,
            redirectUri: config.redirectUri,
            codeVerifier: statePayload.codeVerifier
        })
        if (!tokens.id_token) throw new Error('Google token response does not contain an ID token')

        const identity = await verifyGoogleIdToken(tokens.id_token, { clientId: config.clientId })
        if (identity.nonce !== statePayload.nonce) return fail(res, config, 'invalid_state', 400)
        if (identity.email_verified !== true) return fail(res, config, 'email_not_verified')

        const email = String(identity.email || '').toLowerCase()
        if (!isAllowedEmail(email, config.allowedDomains)) return fail(res, config, 'domain_not_allowed')
        if (identity.hd && !isAllowedDomain(identity.hd, config.allowedDomains)) {
            return fail(res, config, 'domain_not_allowed')
        }

        const user = await findOrCreateUser(identity, email)

        const token = jwt.sign(appTokenPayload(user), secret, { expiresIn: '2h' })
        if (config.successRedirect) {
            return res.redirect(`${config.successRedirect}#token=${encodeURIComponent(token)}`)
        }
        return res.status(200).json({ message: 'Login Successfully!', token })
    } catch (e) {
        if (e.code === 'account_conflict') return fail(res, config, 'account_conflict')
        if (e.code === 'account_inactive') return fail(res, config, 'account_inactive')
        if (e.code === 'account_rejected') return fail(res, config, 'account_rejected')
        console.error('Google OAuth callback failed:', e.message)
        return fail(res, config, 'oauth_failed', 500)
    }
}

module.exports = {
    googleLogin,
    googleCallback
}
