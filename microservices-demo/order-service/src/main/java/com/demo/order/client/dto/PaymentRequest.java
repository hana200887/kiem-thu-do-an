package com.demo.order.client.dto;

import java.math.BigDecimal;

public record PaymentRequest(Long orderId, BigDecimal amount, boolean forceFail) {
}
