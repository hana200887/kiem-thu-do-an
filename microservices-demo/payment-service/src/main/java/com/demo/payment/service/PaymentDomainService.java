package com.demo.payment.service;

import com.demo.payment.dto.PaymentRequest;
import com.demo.payment.dto.PaymentResponse;
import com.demo.payment.entity.PaymentTransaction;
import com.demo.payment.repository.PaymentTransactionRepository;
import org.springframework.stereotype.Service;

@Service
public class PaymentDomainService {

    private final PaymentTransactionRepository paymentTransactionRepository;

    public PaymentDomainService(PaymentTransactionRepository paymentTransactionRepository) {
        this.paymentTransactionRepository = paymentTransactionRepository;
    }

    public PaymentResponse pay(PaymentRequest request) {
        PaymentTransaction tx = new PaymentTransaction();
        tx.setOrderId(request.orderId());
        tx.setAmount(request.amount());

        if (request.forceFail()) {
            tx.setStatus("FAILED");
            paymentTransactionRepository.save(tx);
            return new PaymentResponse(false, "FAILED", "Payment failed due to forceFail=true");
        }

        tx.setStatus("PAID");
        paymentTransactionRepository.save(tx);
        return new PaymentResponse(true, "PAID", "Payment successful");
    }
}
