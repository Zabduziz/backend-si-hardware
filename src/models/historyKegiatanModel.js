'use Strict'
const { Model } = require('sequelize')
module.exports = (sequelize, DataTypes) => {
    class historyKegiatanModel extends Model {
        static associate(models) {
            this.belongsTo(models.userModel, { foreignKey: 'idUser' })
            this.belongsTo(models.tipePraktikumModel, { foreignKey: 'idPraktikum' })
            this.belongsTo(models.ruangLabModel, { foreignKey: 'idLab' })
            this.belongsTo(models.dosenModel, { foreignKey: 'idDosen' })
            this.belongsTo(models.kelasModel, { foreignKey: 'idKelas' })
            this.belongsTo(models.kelasDosenModel, { foreignKey: 'idKelasDosen' })
            this.belongsTo(models.userModel, { foreignKey: 'approvedBy', as: 'approver' })
            this.hasMany(models.historyDetailModel, { foreignKey: 'idHistory' })
        }
    }
    historyKegiatanModel.init({
        idHistory: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            allowNull: false,
            unique: true,
            primaryKey: true
        },
        idUser: {
            type: DataTypes.STRING,
            allowNull: false,
            references: {
                model: 'user-table',
                key: 'idUser'
            },
            onDelete: 'CASCADE',
            onUpdate: 'CASCADE'
        },
        idPraktikum: {
            type: DataTypes.STRING,
            allowNull: false,
            references: {
                model: 'tipepraktikum-table',
                key: 'idPraktikum'
            },
            onDelete: 'CASCADE',
            onUpdate: 'CASCADE'
        },
        idLab: {
            type: DataTypes.STRING,
            allowNull: false,
            references: {
                model: 'ruanglab-table',
                key: 'idLab'
            },
            onDelete: 'CASCADE',
            onUpdate: 'CASCADE'
        },
        idDosen: {
            type: DataTypes.STRING,
            allowNull: false,
            references: {
                model: 'dosen-table',
                key: 'idDosen'
            },
            onDelete: 'CASCADE',
            onUpdate: 'CASCADE'
        },
        idKelas: {
            type: DataTypes.STRING,
            allowNull: false,
            references: {
                model: 'kelas-table',
                key: 'idKelas'
            },
            onDelete: 'CASCADE',
            onUpdate: 'CASCADE'
        },
        idKelasDosen: {
            type: DataTypes.INTEGER,
            allowNull: true,
            references: {
                model: 'kelasdosen-table',
                key: 'idKelasDosen'
            },
            onDelete: 'RESTRICT',
            onUpdate: 'CASCADE'
        },
        pertemuan: {
            type: DataTypes.INTEGER,
            allowNull: false,
            validate: {
                isInt: true,
                min: 1,
                max: 16
            }
        },
        status_approval: {
            type: DataTypes.ENUM('pending', 'approved', 'rejected'),
            allowNull: false,
            defaultValue: 'pending'
        },
        approvedBy: {
            type: DataTypes.STRING,
            allowNull: true,
            references: {
                model: 'user-table',
                key: 'idUser'
            },
            onDelete: 'SET NULL',
            onUpdate: 'CASCADE'
        },
        approvedAt: {
            type: DataTypes.DATE,
            allowNull: true
        },
        rejectionReason: {
            type: DataTypes.TEXT,
            allowNull: true
        },
        tanggal: {
            type: DataTypes.DATEONLY,
            allowNull: false,
        },
        waktu: {
            type: DataTypes.TIME,
            allowNull: false,
        },
        tindakLanjut: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        ttd: {
            type: DataTypes.STRING,
            allowNull: false,
        },
        createdAt: {
            type: DataTypes.DATE,
            allowNull: false,
            defaultValue: sequelize.literal("CURRENT_TIMESTAMP")
        },
        updatedAt: {
            type: DataTypes.DATE,
            allowNull: false,
            defaultValue: sequelize.literal("CURRENT_TIMESTAMP")
        }
    }, {
        sequelize,
        modelName: 'historyKegiatanModel',
        tableName: 'historykegiatan-table'
    })
    return historyKegiatanModel
}