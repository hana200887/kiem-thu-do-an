package com.demo.order.dto;

import java.math.BigDecimal;

public record OrderResponse(
        Long orderId,
        String status,
        BigDecimal totalAmount,
        String trackingNumber,
        String message
) {
}
