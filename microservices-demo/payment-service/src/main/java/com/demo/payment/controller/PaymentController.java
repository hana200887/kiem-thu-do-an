package com.demo.payment.controller;

import com.demo.payment.dto.PaymentRequest;
import com.demo.payment.dto.PaymentResponse;
import com.demo.payment.service.PaymentDomainService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/payments")
public class PaymentController {

    private final PaymentDomainService paymentDomainService;

    public PaymentController(PaymentDomainService paymentDomainService) {
        this.paymentDomainService = paymentDomainService;
    }

    @PostMapping("/pay")
    public PaymentResponse pay(@Valid @RequestBody PaymentRequest request) {
        return paymentDomainService.pay(request);
    }
}
