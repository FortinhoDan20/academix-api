const Payment = require("../models/payment");
const Year = require('../models/anneeScolaire')
const Fees = require("../models/fees");
const generateReceipt = require("../utils/generateReceipt");
const RevAcademix = require("../models/revAcademix");
const RevSchool = require("../models/revSchool");
const asyncHandler = require("express-async-handler");
const Register = require("../models/register");
const generatePaymentNumber = require("../utils/generatePaymentNumber");



const getAllPaids = asyncHandler(async (req, res) => {
  try {

    const payments = await Payment.find({
      schoolId: req.user.schoolId,
    })
      .populate("cashierId")
      .populate({
        path: "registerId",
        populate: [
          {
            path: "studentId",
            select: "matricule nom postnom prenom sexe",
          },
          {
            path: "classroomId",
            select: "name",
          },
          {
            path: "cycleId",
            select: "name",
          },
          {
            path: "yearId",
            select: "year",
          },
          {
            path: "sectionId",
            select: "name",
          },
          {
            path: "optionId",
            select: "name",
          },
        ],
      });

    res.status(200).json({
      error: false,
      data: payments,
    });
  } catch (e) {
    res.status(500).json({
      error: true,
      message: e.message,
    });
  }
});

const getCurrentPaids = asyncHandler(async (req, res) => {
  try {
    const currentYear = await Year.findOne({
          current: true,
        });
    
        if (!currentYear) {
          return res.status(404).json({
            message: "Aucune année scolaire en cours.",
          });
        }
    const payments = await Payment.find({
      schoolId: req.user.schoolId,
      yearId: currentYear._id,
    })
      .populate("cashierId", "name")
      .populate({
        path: "registerId",
        populate: [
          {
            path: "studentId",
            select: "matricule nom postnom prenom sexe",
          },
          {
            path: "classroomId",
            select: "name",
          },
          {
            path: "cycleId",
            select: "name",
          },
          {
            path: "yearId",
            select: "year",
          },
          {
            path: "sectionId",
            select: "name",
          },
          {
            path: "optionId",
            select: "name",
          },
        ],
      })
      .populate("yearId", "year")

    res.status(200).json({
      error: false,
      data: payments,
    });
  } catch (e) {
    res.status(500).json({
      error: true,
      message: e.message,
    });
  }
});

const putYearAllPayment = asyncHandler(async (req, res) => {
  try {
    const currentYear = await Year.findOne({ current: true });

    if (!currentYear) {
      return res.status(404).json({
        error: true,
        message: "Aucune année scolaire en cours.",
      });
    }

    const result = await Payment.updateMany(
      {
        $or: [
          { yearId: { $exists: false } },
          { yearId: null }
        ]
      },
      {
        $set: {
          yearId: currentYear._id,
        },
      }
    );

    return res.status(200).json({
      error: false,
      message: "Tous les paiements ont été mis à jour.",
      modifiedCount: result.modifiedCount,
      matchedCount: result.matchedCount,
    });
  } catch (e) {
    console.error(e);

    return res.status(500).json({
      error: true,
      message: e.message,
    });
  }
});


const getRegisterRecu = asyncHandler(async (req, res) => {
  try {
    const payment = await Payment.findById(req.params.id)
      .populate("cashierId")
      .populate("schoolId", "SchoolName")
      .populate({
        path: "registerId",
        populate: [
          {
            path: "studentId",
            select: "matricule nom postnom prenom sexe",
          },
          {
            path: "classroomId",
            select: "name",
          },
          {
            path: "cycleId",
            select: "name",
          },
          {
            path: "yearId",
            select: "year",
          },
          {
            path: "sectionId",
            select: "name",
          },
          {
            path: "optionId",
            select: "name",
          },
        ],
      });

    if (!payment) {
      return res.status(404).json({
        error: true,
        message: "Paiement introuvable",
      });
    }

    res.status(200).json({
      error: false,
      data: payment,
    });
  } catch (e) {
    res.status(500).json({
      error: true,
      message: e.message,
    });
  }
});

module.exports = { getAllPaids, getCurrentPaids, getRegisterRecu, putYearAllPayment };
