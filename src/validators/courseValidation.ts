import Joi from 'joi';

export const AddCourseSchema=Joi.object({
    courseTitle:Joi.string().required(),
    instructor:Joi.string().required(),
    date:Joi.string().required(),
    minEmployees:Joi.number().min(1).required(),
    maxEmployees:Joi.number().min(1).required()
});

export const RegisterSchema=Joi.object({
    employeeName:Joi.string().required(),
    email:Joi.string().email().required(),
    courseOfferingId:Joi.string().required()
});

export const CancelSchema=Joi.object({
    registrationNumber:Joi.string().required(),
    courseOfferingId:Joi.string().required()
})