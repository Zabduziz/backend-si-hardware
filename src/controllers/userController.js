const { userModel } = require('../models')
const { Op } = require('sequelize')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const { generateId } = require('../helper/idGenerator')

const SECRET_KEY = process.env.SECRET_KEY_TOKEN

// REGISTER
const register = async (req, res) => {
    const { email, nama, nim, password } = req.body
    if (!password) { return res.status(400).send({ error: 'Password is required' }) }
    if (password.length < 8) {
        return res.status(400).json({ message: "Password must at least 8 characters!" })
    }
    const numberRegex = /[0-9]+/
    if (!numberRegex.test(password)) {
        return res.status(400).json({ message: "Password must at least 1 number!" })
    }
    const upperCaseRegex = /[A-Z]+/
    if (!upperCaseRegex.test(password)) {
        return res.status(400).json({ message: "Password must at least 1 Capital character!" })
    }

    if (!email) { return res.status(400).json({ message: "Please input the Email!" }) }
    const emailRegex = /^[a-zA-Z0-9._%+-]+@mahasiswa\.unikom\.ac\.id$/;
    if (!emailRegex.test(email)) {
        return res.status(400).json({ message: "Please use your UNIKOM email!" })
    }

    if (!nama) { return res.status(400).json({ message: "Please input your name!" }) }
    const nameRegex = /^[A-Za-z ]{1,30}$/
    if (!nameRegex.test(nama)) {
        return res.status(400).json({ message: "Name must be letters only and max 30 characters" })
    }

    if (!nim) { return res.status(400).json({ message: "Please input your NIM!" }) }
    const nimRegex = /^\d{8}$/
    if (!nimRegex.test(nim)) {
        return res.status(400).json({ message: "NIM must be 8 digits!" })
    }

    try {
        const existingUser = await userModel.findOne({
            where: { email: email }
        })
        if (existingUser) {
            return res.status(409).json({ message: "Email already exists! Please use another email!" })
        }
        const existingNim = await userModel.findOne({
            where: { nim: nim }
        })
        if (existingNim) {
            return res.status(409).json({ message: "NIM already exists! Please use another NIM!" })
        }
        
        const hashedPassword = await bcrypt.hash(password, 10)

        const newidUser = await generateId(userModel, 'idUser', 'USR')
        const user = await userModel.create({
            idUser: newidUser,
            idRole: 'AST',
            email: email,
            nama: nama,
            nim: nim,
            password: hashedPassword,
            status: 'PENDING',
            authProvider: 'local'
        })

        const data = user.toJSON()
        delete data.password
        res.status(201).json({ message: "User created successfully.", data })
    } catch (e) {
        console.error(e)
        res.status(500).json({ message: e.message })
    }
}

// LOGIN
const login = async (req, res) => {
    const { nim, password } = req.body
    if (!nim || !password) { return res.status(400).json({ message: "Please insert value in the field!" }) }
    const nimRegex = /^\d{8}$/;
    if (!nimRegex.test(nim)) {
        return res.status(400).json({ message: "NIM must be 8 digits!" });
    }
    try {
        const user = await userModel.findOne({
            where: { nim: nim }
        })
        if (!user) { return res.status(404).json({ message: "User not found!" }) }
        if (user.status === 'REJECTED') {
            const body = { message: "This account has been rejected!" }
            if (user.rejectionReason) body.rejectionReason = user.rejectionReason
            return res.status(403).json(body)
        }
        if (user.status === 'PENDING') {
            return res.status(403).json({ message: "This account does not activated yet!" })
        }
        if (user.status !== 'ACTIVE') {
            return res.status(403).json({ message: "This account is not active!" })
        }

        if (!user.password) {
            return res.status(403).json({ message: "This account uses Google login. Please sign in with Google." })
        }

        const validPassword = await bcrypt.compare(password, user.password)
        if (!validPassword) return res.status(401).json({ message: "Wrong Password!" })

        const payload = {
            idUser: user.idUser,
            idRole: user.idRole,
            nama: user.nama
        }

        const token = jwt.sign(payload, SECRET_KEY, { expiresIn: '2h' })
        res.status(200).json({ message: "Login Successfully!", token: token })
    } catch (e) {
        console.error(e.message)
        res.status(500).json({ message: e.message })
    }
}

// APPROVE USER (ADMIN) — hanya transisi dari PENDING (atau DISABLED untuk re-activate)
const updateStatus = async (req, res) => {
    const idUser = req.params.idUser
    if (!idUser) { return res.status(400).json({ message: "Please insert value in the field!" }) }
    const role = req.user.idRole
    if (role !== 'ADM') { return res.status(403).json({ message: "You are not Admin!" }) }
    try {
        const [affected] = await userModel.update(
            {
                status: 'ACTIVE',
                rejectedAt: null,
                rejectedById: null,
                rejectionReason: null
            },
            {
                where: {
                    idUser,
                    status: { [Op.in]: ['PENDING', 'DISABLED'] }
                }
            }
        )
        if (!affected) {
            const user = await userModel.findOne({
                where: { idUser },
                attributes: ['idUser', 'status']
            })
            if (!user) { return res.status(404).json({ message: "User not found!" }) }
            return res.status(409).json({
                message: "User has already been processed or is not pending!",
                status: user.status
            })
        }
        res.status(200).json({
            message: `User ${idUser} successfully updated!`,
            data: { idUser, status: 'ACTIVE' }
        })
    } catch (e) {
        console.error(e.message)
        res.status(500).json({ message: e.message })
    }
}

// REJECT USER (ADMIN) — hanya dari PENDING, conditional update aman dari race/double-click
const rejectUser = async (req, res) => {
    const idUser = req.params.idUser
    if (!idUser) { return res.status(400).json({ message: "Please insert value in the field!" }) }
    const role = req.user.idRole
    if (role !== 'ADM') { return res.status(403).json({ message: "You are not Admin!" }) }

    const rawReason = req.body ? req.body.rejectionReason : undefined
    if (rawReason !== undefined && rawReason !== null && typeof rawReason !== 'string') {
        return res.status(400).json({ message: "rejectionReason must be a string!" })
    }
    const reason = typeof rawReason === 'string' ? rawReason.trim() : ''
    if (reason.length > 1000) {
        return res.status(400).json({ message: "rejectionReason maksimal 1000 karakter." })
    }

    try {
        const [affected] = await userModel.update(
            {
                status: 'REJECTED',
                rejectedAt: new Date(),
                rejectedById: req.user.idUser,
                rejectionReason: reason || null
            },
            {
                where: { idUser, status: 'PENDING' }
            }
        )
        if (!affected) {
            const user = await userModel.findOne({
                where: { idUser },
                attributes: ['idUser', 'status']
            })
            if (!user) { return res.status(404).json({ message: "User not found!" }) }
            return res.status(409).json({
                message: "User has already been processed!",
                status: user.status
            })
        }
        res.status(200).json({
            message: `User ${idUser} successfully rejected!`,
            data: { idUser, status: 'REJECTED' }
        })
    } catch (e) {
        console.error(e.message)
        res.status(500).json({ message: e.message })
    }
}

// DEACTIVATE USER (ADMIN) — ACTIVE -> DISABLED
const deactivateUser = async (req, res) => {
    const idUser = req.params.idUser
    if (!idUser) { return res.status(400).json({ message: "Please insert value in the field!" }) }
    const role = req.user.idRole
    if (role !== 'ADM') { return res.status(403).json({ message: "You are not Admin!" }) }
    try {
        const [affected] = await userModel.update(
            { status: 'DISABLED' },
            { where: { idUser, status: 'ACTIVE' } }
        )
        if (!affected) {
            const user = await userModel.findOne({
                where: { idUser },
                attributes: ['idUser', 'status']
            })
            if (!user) { return res.status(404).json({ message: "User not found!" }) }
            return res.status(409).json({
                message: "Only active users can be deactivated!",
                status: user.status
            })
        }
        res.status(200).json({
            message: `User ${idUser} successfully deactivated!`,
            data: {
                idUser,
                status: 'DISABLED'
            }
        })
    } catch (e) {
        console.error(e.message)
        res.status(500).json({ message: e.message })
    }
}

const getAllUsers = async (req, res) => {
    const role = req.user.idRole
    if (role !== 'ADM') { return res.status(403).json({ message: "You are not Admin!" }) }
    try {
        const allUsers = await userModel.findAll({
            attributes: ['idUser', 'idRole', 'email', 'nama', 'nim', 'status', 'rejectedAt', 'rejectedById', 'rejectionReason'],
            order: [['createdAt', 'DESC'], ['idUser', 'DESC']]
        })
        res.status(200).json({
            message: 'Successfully get all users',
            data: allUsers
        })
    } catch (e) {
        console.error(e.message)
        res.status(500).json({ message: e.message })
    }
}

const getInfo = async (req, res) => {
    const idUser = req.user.idUser
    try {
        const info = await userModel.findOne({
            where: {
                idUser: idUser
            },
            attributes: ['nim', 'nama', 'idRole', 'email']
        })
        res.status(200).json({
            message: 'Successfully get info account',
            data: info
        })
    } catch (e) {
        console.error(e.message)
        res.status(500).json({ message: e.message })
    }
}

// ADMIN REGISTER
const addAdmin = async (req, res) => {
    const { email, nama, nim, password } = req.body
    if (!password) { return res.status(400).send({ error: 'Password is required' }) }
    if (password.length < 8) {
        return res.status(400).json({ message: "Password must at least 8 characters!" })
    }
    const numberRegex = /[0-9]+/
    if (!numberRegex.test(password)) {
        return res.status(400).json({ message: "Password must at least 1 number!" })
    }
    const upperCaseRegex = /[A-Z]+/
    if (!upperCaseRegex.test(password)) {
        return res.status(400).json({ message: "Password must at least 1 Capital character!" })
    }

    if (!email) { return res.status(400).json({ message: "Please input the Email!" }) }
    const emailRegex = /^[a-zA-Z0-9._%+-]+@mahasiswa\.unikom\.ac\.id$/;
    if (!emailRegex.test(email)) {
        return res.status(400).json({ message: "Please use your UNIKOM email!" })
    }

    if (!nama) { return res.status(400).json({ message: "Please input your name!" }) }
    const nameRegex = /^[A-Za-z ]{1,30}$/
    if (!nameRegex.test(nama)) {
        return res.status(400).json({ message: "Name must be letters only and max 30 characters" })
    }

    if (!nim) { return res.status(400).json({ message: "Please input your NIM!" }) }
    const nimRegex = /^\d{8}$/
    if (!nimRegex.test(nim)) {
        return res.status(400).json({ message: "NIM must be 8 digits!" })
    }

    try {
        const existingUser = await userModel.findOne({
            where: { email: email }
        })
        if (existingUser) {
            return res.status(409).json({ message: "Email already exists! Please use another email!" })
        }
        const existingNim = await userModel.findOne({
            where: { nim: nim }
        })
        if (existingNim) {
            return res.status(409).json({ message: "NIM already exists! Please use another NIM!" })
        }

        const hashedPassword = await bcrypt.hash(password, 10)

        const newidUser = await generateId(userModel, 'idUser', 'USR')
        const user = await userModel.create({
            idUser: newidUser,
            idRole: 'ADM',
            email: email,
            nama: nama,
            nim: nim,
            password: hashedPassword,
            status: 'PENDING'
        })

        const data = user.toJSON()
        delete data.password
        res.status(201).json({ message: "User created successfully.", data })
    } catch (e) {
        console.error(e)
        res.status(500).json({ message: e.message })
    }
}

module.exports = {
    register,
    login,
    updateStatus,
    rejectUser,
    deactivateUser,
    getAllUsers,
    getInfo,
    addAdmin
}