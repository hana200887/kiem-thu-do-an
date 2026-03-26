package com.demo.shipping.dto;

public record ShipmentResponse(
        boolean success,
        String status,
        String trackingNumber,
        String message
) {
}
