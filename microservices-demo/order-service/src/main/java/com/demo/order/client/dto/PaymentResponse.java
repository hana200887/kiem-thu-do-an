package com.demo.order.client.dto;

public record PaymentResponse(boolean success, String status, String message) {
}
