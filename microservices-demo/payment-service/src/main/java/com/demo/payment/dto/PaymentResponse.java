package com.demo.payment.dto;

public record PaymentResponse(
        boolean success,
        String status,
        String message
) {
}
