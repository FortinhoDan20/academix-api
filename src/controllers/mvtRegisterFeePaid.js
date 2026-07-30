const Payment = require("../models/payment");
const Year = require("../models/anneeScolaire");
const Fees = require("../models/fees");
const generateReceipt = require("../utils/generateReceipt");
const RevAcademix = require("../models/revAcademix");
const RevSchool = require("../models/revSchool");
const asyncHandler = require("express-async-handler");
const Register = require("../models/register");
const generatePaymentNumber = require("../utils/generatePaymentNumber");

const newRegisterPaid = asyncHandler(async (req, res) => {
  try {
    const {
      registerId,
      amountPaid,
      month = null,
      tranche = null,
      paymentMode = null,
    } = req.body;

    // =========================
    // VALIDATION
    // =========================

    if (!registerId) {
      return res.status(400).json({
        error: true,
        message: "L'identifiant de l'inscription est obligatoire.",
      });
    }

    const montant = Number(amountPaid);

    if (isNaN(montant) || montant <= 0) {
      return res.status(400).json({
        error: true,
        message: "Montant invalide.",
      });
    }

    // =========================
    // RECHERCHE INSCRIPTION
    // =========================

    const register = await Register.findById(registerId)
      .populate("studentId", "matricule nom postnom prenom sexe")
      .populate("yearId", "year")
      .populate("cycleId", "name")
      .populate("sectionId", "name")
      .populate("optionId", "name")
      .populate("classroomId", "name");

    if (!register) {
      return res.status(404).json({
        error: true,
        message: "Inscription introuvable.",
      });
    }
    
    const feeConfig = await Fees.findOne({
        schoolId: req.user.schoolId,
        cycleId: register.cycleId._id,
      });

      if (!feeConfig) {
        return res.status(404).json({
          error: true,
          message: "Configuration des frais introuvable.",
        });
      }

      const isInscription = register.registrationFeePaid !== true;

      console.log("isInscription :", isInscription)

      if (isInscription){

        const existingPayment = await Payment.findOne({
          registerId,
        });
  
        if (existingPayment) {
          return res.status(400).json({
            error: true,
            message: "Les frais d'inscription sont déjà payés.",
          });
        }
  
        if (montant !== Number(feeConfig.registerTotal)) {
          return res.status(400).json({
            error: true,
            message: `Le montant attendu est ${feeConfig.registerTotal} $`,
          });
        }
  
        const paymentNumber = await generatePaymentNumber(req.user.schoolId);
  
        const payment = await Payment.create({
                schoolId: req.user.schoolId,
                yearId: register.yearId?._id || register.yearId,
                paymentNumber,
                registerId,
                amountPaid: montant,
                typeFee: "inscription",
                month: null,
                tranche: null,
                paymentMode: null,
                cashierId: req.user.id,
              });
  
        if (!req.user.exempt) {
                const academixShare = Number(feeConfig.systemFee) * 0.7;
        
                const schoolShare = Number(feeConfig.systemFee) * 0.3;
        
                await RevAcademix.create({
                  schoolId: req.user.schoolId,
        
                  paymentId: payment._id,
        
                  registerId: register._id,
        
                  feeConfig: academixShare,
        
                  erp: academixShare * 0.5,
        
                  maintenance: academixShare * 0.1,
        
                  agent: academixShare * 0.4,
                });
        
                await RevSchool.create({
                  schoolId: req.user.schoolId,
        
                  paymentId: payment._id,
        
                  registerId: register._id,
        
                  feeConfig: schoolShare,
                });
              }
        await Register.findByIdAndUpdate(registerId,{registrationFeePaid: true,},{returnDocument: "after",},); 
        
        return res.status(201).json({
          error: false,      
          message: "Frais d'inscription enregistrés avec succès.",
          payment
                
        });
      }
      const reste = Number(register.reste || 0);

      if (reste <= 0) {
        return res.status(400).json({
          error: true,
          message: "Tous les frais scolaires sont déjà réglés.",
        });
      }
      
      if (montant > reste) {
        return res.status(400).json({
          error: true,
      
          message: `Le montant dépasse le reste (${reste} $).`,
        });
      }
      
      const paymentNumber = await generatePaymentNumber(req.user.schoolId);
      const payment = await Payment.create({
            schoolId: req.user.schoolId,      
            yearId: register.yearId?._id || register.yearId,      
            paymentNumber,      
            registerId,      
            amountPaid: montant,      
            typeFee: "frais scolaire",      
            month,      
            tranche,      
            paymentMode,      
            cashierId: req.user.id,
          }); 
      
      const newRest = Math.max(0, reste - montant);
      const nouveauMontantPaye = Number(register.montantPaye || 0) + montant;


       await Register.findByIdAndUpdate(
            registerId,      
            {
              reste: newRest,      
              montantPaye: nouveauMontantPaye,      
              paidStatus: newRest === 0 ? "SOLDE" : "PAIEMENT_ENCOURS",

            },
      
            {
              returnDocument: "after",
            },
          );
      
        return res.status(201).json({
            error: false,
            message: "Le paiement a été enregistré avec succès.",
            payment,      
            resteAvantPaiement: reste,      
            resteApresPaiement: newRest,
          });
      

  } catch (e) {
    return res.status(500).json({
      error: true,

      message: e.message,
    });
    
    
  }
});
const getAllRegisterPaid = asyncHandler(async (req, res) => {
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
      registrationFeePaid: true,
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

module.exports = { newRegisterPaid, getAllRegisterPaid, getRegisterRecu };
